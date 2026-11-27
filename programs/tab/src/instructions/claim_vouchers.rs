//! `claim_vouchers(entries)`: the stall claims a batch of vouchers in one instruction.
//!
//! Transaction layout:
//!   [.., Ed25519 precompile ix with N signatures, claim_vouchers(entries[0..N])]
//! Remaining accounts: N pairs `(tab_i, stall_claim_i)`, both writable, in entry order.
//! Signature i in the Ed25519 instruction must be the spend-key signature of voucher i.
//!
//! All checks from AGENTS.md section 4.4 are numbered below.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{
    allocate, assign, create_account, transfer, Allocate, Assign, CreateAccount, Transfer,
};
use anchor_spl::token::{
    transfer_checked, Mint, Token, TokenAccount, TransferChecked,
};
use solana_instructions_sysvar::ID as INSTRUCTIONS_SYSVAR_ID;

use crate::constants::{CLAIM_SEED, EVENT_SEED, STALL_SEED, TAB_SEED};
use crate::ed25519::{load_previous_ed25519_instruction, parse_verified_signatures};
use crate::errors::TabError;
use crate::events::Shortfall;
use crate::state::{Event, Stall, StallClaim, Tab};
use crate::voucher::{voucher_bytes, VOUCHER_LEN};

const BPS_DENOMINATOR: u128 = 10_000;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Debug)]
pub struct ClaimEntry {
    /// The voucher's `cumulative_amount` (token base units).
    pub cumulative_amount: u64,
}

#[derive(Accounts)]
pub struct ClaimVouchers<'info> {
    /// The stall wallet. Signs, and pays rent for new StallClaim accounts.
    #[account(mut)]
    pub wallet: Signer<'info>,

    pub event: Box<Account<'info, Event>>,

    #[account(
        seeds = [STALL_SEED, event.key().as_ref(), wallet.key().as_ref()],
        bump = stall.bump,
        has_one = event,
        has_one = wallet,
        constraint = stall.active @ TabError::StallInactive
    )]
    pub stall: Box<Account<'info, Stall>>,

    #[account(address = event.mint @ TabError::InvalidMint)]
    pub mint: Box<Account<'info, Mint>>,

    #[account(mut, address = event.vault @ TabError::InvalidVault)]
    pub vault: Box<Account<'info, TokenAccount>>,

    /// Receives `pay - fee`. Must belong to the stall wallet.
    #[account(
        mut,
        token::mint = mint,
        token::authority = wallet,
        token::token_program = token_program
    )]
    pub stall_token: Box<Account<'info, TokenAccount>>,

    /// Receives the festival fee. Must belong to the event organizer.
    #[account(
        mut,
        token::mint = mint,
        token::authority = event.organizer,
        token::token_program = token_program
    )]
    pub organizer_token: Box<Account<'info, TokenAccount>>,

    /// CHECK: address is constrained to the instructions sysvar and it is only read
    /// through `load_*_checked`, which re-check the address.
    #[account(address = INSTRUCTIONS_SYSVAR_ID)]
    pub instructions: UncheckedAccount<'info>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_claim_vouchers<'info>(
    ctx: Context<'info, ClaimVouchers<'info>>,
    entries: Vec<ClaimEntry>,
) -> Result<()> {
    let n = entries.len();
    require!(n > 0, TabError::EmptyBatch);
    require!(
        ctx.remaining_accounts.len() == n * 2,
        TabError::InvalidRemainingAccounts
    );
    require!(
        Clock::get()?.unix_timestamp < ctx.accounts.event.settle_ts,
        TabError::EventSettled
    );

    // Check 1: the Ed25519 instruction is the one immediately before this one.
    let ed25519_ix =
        load_previous_ed25519_instruction(&ctx.accounts.instructions.to_account_info())?;
    // Check 2: every offsets record points inside that instruction (u16::MAX).
    let signatures = parse_verified_signatures(&ed25519_ix.data)?;
    // Check 5: exactly one signature per voucher; signature i belongs to entry i.
    require!(signatures.len() == n, TabError::SignatureCountMismatch);

    let event_key = ctx.accounts.event.key();
    let stall_key = ctx.accounts.stall.key();
    let fee_bps = u128::from(ctx.accounts.event.fee_bps);
    let wallet_info = ctx.accounts.wallet.to_account_info();
    let system_program_info = ctx.accounts.system_program.to_account_info();

    let mut total_to_stall: u64 = 0;
    let mut total_fee: u64 = 0;
    let mut seen_tabs: Vec<Pubkey> = Vec::with_capacity(n);

    for (i, entry) in entries.iter().enumerate() {
        let tab_info = &ctx.remaining_accounts[2 * i];
        let claim_info = &ctx.remaining_accounts[2 * i + 1];
        require!(
            tab_info.is_writable && claim_info.is_writable,
            TabError::AccountNotWritable
        );
        // Each tab at most once per batch, so no entry reads a stale copy of a tab
        // or claim that an earlier entry already changed.
        require!(!seen_tabs.contains(tab_info.key), TabError::DuplicateTab);
        seen_tabs.push(*tab_info.key);

        // Owner = this program and Tab discriminator; then it must be this event's
        // tab at its canonical PDA.
        let mut tab: Account<'info, Tab> = Account::try_from(tab_info)?;
        require_keys_eq!(tab.event, event_key, TabError::InvalidTab);
        let expected_tab = Pubkey::create_program_address(
            &[TAB_SEED, event_key.as_ref(), tab.owner.as_ref(), &[tab.bump]],
            &crate::ID,
        )
        .map_err(|_| TabError::InvalidTab)?;
        require_keys_eq!(expected_tab, *tab_info.key, TabError::InvalidTab);
        // Defense in depth: claims close at settle_ts and refunds open at settle_ts,
        // so a refunded tab can never be claimed. Keep it explicit anyway: if the two
        // windows ever overlapped, the vault would be paid out twice.
        require!(!tab.refunded, TabError::AlreadyRefunded);

        let sig = &signatures[i];
        // Check 3: signed by this tab's spend key.
        require_keys_eq!(sig.pubkey, tab.spend_key, TabError::WrongSpendKey);
        // Check 4: the signed message is, byte for byte, the voucher we rebuild.
        let expected = voucher_bytes(&event_key, &stall_key, tab_info.key, entry.cumulative_amount);
        require!(
            sig.message.len() == VOUCHER_LEN && sig.message == expected.as_slice(),
            TabError::VoucherMismatch
        );

        let mut claim = load_or_init_stall_claim(
            claim_info,
            tab_info.key,
            &stall_key,
            &wallet_info,
            &system_program_info,
        )?;

        // Check 6: only the part above what this stall already claimed for this tab.
        let new = entry
            .cumulative_amount
            .checked_sub(claim.claimed_cumulative)
            .ok_or(TabError::NothingToClaim)?;
        require!(new > 0, TabError::NothingToClaim);

        // Check 7: pay what the tab still has, split the fee (rounded down).
        let available = tab
            .deposited
            .checked_sub(tab.claimed_total)
            .ok_or(TabError::MathOverflow)?;
        let pay = new.min(available);
        let fee = u64::try_from(
            u128::from(pay)
                .checked_mul(fee_bps)
                .ok_or(TabError::MathOverflow)?
                / BPS_DENOMINATOR,
        )
        .map_err(|_| TabError::MathOverflow)?;
        let to_stall = pay.checked_sub(fee).ok_or(TabError::MathOverflow)?;

        total_to_stall = total_to_stall
            .checked_add(to_stall)
            .ok_or(TabError::MathOverflow)?;
        total_fee = total_fee.checked_add(fee).ok_or(TabError::MathOverflow)?;
        tab.claimed_total = tab
            .claimed_total
            .checked_add(pay)
            .ok_or(TabError::MathOverflow)?;
        // The voucher is settled up to its cumulative amount even if the tab ran
        // short; the unpaid part is reported once through Shortfall.
        claim.claimed_cumulative = entry.cumulative_amount;

        // Check 8: report the unpaid part.
        if pay < new {
            emit!(Shortfall {
                tab: *tab_info.key,
                stall: stall_key,
                missing: new.checked_sub(pay).ok_or(TabError::MathOverflow)?,
            });
        }

        tab.exit(&crate::ID)?;
        claim.exit(&crate::ID)?;
    }

    // Two transfers for the whole batch, signed by the Event PDA (the vault authority).
    let event = &ctx.accounts.event;
    let event_id = event.event_id.to_le_bytes();
    let event_seeds: &[&[u8]] = &[
        EVENT_SEED,
        event.organizer.as_ref(),
        event_id.as_ref(),
        &[event.bump],
    ];
    let signer_seeds = &[event_seeds];
    let decimals = ctx.accounts.mint.decimals;

    if total_to_stall > 0 {
        transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.stall_token.to_account_info(),
                    authority: ctx.accounts.event.to_account_info(),
                },
                signer_seeds,
            ),
            total_to_stall,
            decimals,
        )?;
    }
    if total_fee > 0 {
        transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.organizer_token.to_account_info(),
                    authority: ctx.accounts.event.to_account_info(),
                },
                signer_seeds,
            ),
            total_fee,
            decimals,
        )?;
    }
    Ok(())
}

/// Loads the StallClaim PDA `["claim", tab, stall]`, creating it (paid by the stall
/// wallet) the first time this stall claims from this tab.
fn load_or_init_stall_claim<'info>(
    claim_info: &'info AccountInfo<'info>,
    tab_key: &Pubkey,
    stall_key: &Pubkey,
    payer: &AccountInfo<'info>,
    system_program: &AccountInfo<'info>,
) -> Result<Account<'info, StallClaim>> {
    let (expected, bump) = Pubkey::find_program_address(
        &[CLAIM_SEED, tab_key.as_ref(), stall_key.as_ref()],
        &crate::ID,
    );
    require_keys_eq!(expected, *claim_info.key, TabError::InvalidStallClaim);

    if claim_info.owner == &System::id() {
        let bump_seed = [bump];
        let seeds: &[&[u8]] = &[CLAIM_SEED, tab_key.as_ref(), stall_key.as_ref(), &bump_seed];
        let signer: &[&[&[u8]]] = &[seeds];
        let space = 8 + StallClaim::INIT_SPACE;
        let rent = Rent::get()?.minimum_balance(space);
        let current = claim_info.lamports();

        if current == 0 {
            create_account(
                CpiContext::new_with_signer(
                    system_program.key(),
                    CreateAccount {
                        from: payer.clone(),
                        to: claim_info.clone(),
                    },
                    signer,
                ),
                rent,
                space as u64,
                &crate::ID,
            )?;
        } else {
            // Someone pre-funded the address (plain create_account would fail):
            // top up to rent-exempt, then allocate and assign, as Anchor's `init` does.
            let top_up = rent.saturating_sub(current);
            if top_up > 0 {
                transfer(
                    CpiContext::new(
                        system_program.key(),
                        Transfer {
                            from: payer.clone(),
                            to: claim_info.clone(),
                        },
                    ),
                    top_up,
                )?;
            }
            allocate(
                CpiContext::new_with_signer(
                    system_program.key(),
                    Allocate {
                        account_to_allocate: claim_info.clone(),
                    },
                    signer,
                ),
                space as u64,
            )?;
            assign(
                CpiContext::new_with_signer(
                    system_program.key(),
                    Assign {
                        account_to_assign: claim_info.clone(),
                    },
                    signer,
                ),
                &crate::ID,
            )?;
        }

        let mut data = claim_info.try_borrow_mut_data()?;
        let mut writer: &mut [u8] = &mut data;
        StallClaim {
            claimed_cumulative: 0,
            bump,
        }
        .try_serialize(&mut writer)?;
    }

    // Owner = this program and StallClaim discriminator.
    Account::try_from(claim_info)
}

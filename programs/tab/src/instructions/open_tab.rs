use anchor_lang::prelude::*;
use anchor_spl::token::{transfer_checked, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::TAB_SEED;
use crate::errors::TabError;
use crate::state::{Event, Tab};

#[derive(Accounts)]
pub struct OpenTab<'info> {
    /// Pays the rent of the Tab account. It may be the same account as `owner`,
    /// or a sponsor so an attendee with 0 SOL can still open a tab.
    #[account(mut)]
    pub payer: Signer<'info>,

    /// The attendee wallet. Signs once; the deposit comes from its token account.
    pub owner: Signer<'info>,

    pub event: Account<'info, Event>,

    #[account(address = event.mint @ TabError::InvalidMint)]
    pub mint: Account<'info, Mint>,

    #[account(mut, address = event.vault @ TabError::InvalidVault)]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        token::mint = mint,
        token::authority = owner,
        token::token_program = token_program
    )]
    pub owner_token: Account<'info, TokenAccount>,

    /// One tab per (event, owner): a second `open_tab` fails because the PDA exists.
    #[account(
        init,
        payer = payer,
        space = 8 + Tab::INIT_SPACE,
        seeds = [TAB_SEED, event.key().as_ref(), owner.key().as_ref()],
        bump
    )]
    pub tab: Account<'info, Tab>,

    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

pub fn handle_open_tab(ctx: Context<OpenTab>, amount: u64, spend_key: Pubkey) -> Result<()> {
    require!(amount > 0, TabError::ZeroAmount);
    // A deposit after settle_ts could never be spent, only refunded.
    require!(
        Clock::get()?.unix_timestamp < ctx.accounts.event.settle_ts,
        TabError::EventSettled
    );

    transfer_checked(
        CpiContext::new(
            ctx.accounts.token_program.key(),
            TransferChecked {
                from: ctx.accounts.owner_token.to_account_info(),
                mint: ctx.accounts.mint.to_account_info(),
                to: ctx.accounts.vault.to_account_info(),
                authority: ctx.accounts.owner.to_account_info(),
            },
        ),
        amount,
        ctx.accounts.mint.decimals,
    )?;

    let tab = &mut ctx.accounts.tab;
    tab.event = ctx.accounts.event.key();
    tab.owner = ctx.accounts.owner.key();
    tab.spend_key = spend_key;
    tab.deposited = amount;
    tab.claimed_total = 0;
    tab.refunded = false;
    tab.bump = ctx.bumps.tab;
    Ok(())
}

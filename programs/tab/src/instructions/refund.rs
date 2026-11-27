use anchor_lang::prelude::*;
use anchor_spl::token::{transfer_checked, Mint, Token, TokenAccount, TransferChecked};

use crate::constants::{EVENT_SEED, TAB_SEED};
use crate::errors::TabError;
use crate::state::{Event, Tab};

#[derive(Accounts)]
pub struct Refund<'info> {
    /// Anyone can trigger the refund; the money always goes to the tab owner.
    pub caller: Signer<'info>,

    pub event: Account<'info, Event>,

    #[account(address = event.mint @ TabError::InvalidMint)]
    pub mint: Account<'info, Mint>,

    #[account(mut, address = event.vault @ TabError::InvalidVault)]
    pub vault: Account<'info, TokenAccount>,

    #[account(
        mut,
        has_one = event,
        seeds = [TAB_SEED, event.key().as_ref(), tab.owner.as_ref()],
        bump = tab.bump
    )]
    pub tab: Account<'info, Tab>,

    /// Must be a token account of the tab owner, so a caller cannot redirect the refund.
    #[account(
        mut,
        token::mint = mint,
        token::authority = tab.owner,
        token::token_program = token_program
    )]
    pub owner_token: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
}

pub fn handle_refund(ctx: Context<Refund>) -> Result<()> {
    require!(
        Clock::get()?.unix_timestamp >= ctx.accounts.event.settle_ts,
        TabError::SettleTimeNotReached
    );
    require!(!ctx.accounts.tab.refunded, TabError::AlreadyRefunded);

    let amount = ctx
        .accounts
        .tab
        .deposited
        .checked_sub(ctx.accounts.tab.claimed_total)
        .ok_or(TabError::MathOverflow)?;

    // Mark as refunded before moving funds, so the instruction can only run once.
    ctx.accounts.tab.refunded = true;

    if amount > 0 {
        let event = &ctx.accounts.event;
        let event_id = event.event_id.to_le_bytes();
        let seeds: &[&[u8]] = &[
            EVENT_SEED,
            event.organizer.as_ref(),
            event_id.as_ref(),
            &[event.bump],
        ];
        let signer_seeds = &[seeds];

        transfer_checked(
            CpiContext::new_with_signer(
                ctx.accounts.token_program.key(),
                TransferChecked {
                    from: ctx.accounts.vault.to_account_info(),
                    mint: ctx.accounts.mint.to_account_info(),
                    to: ctx.accounts.owner_token.to_account_info(),
                    authority: ctx.accounts.event.to_account_info(),
                },
                signer_seeds,
            ),
            amount,
            ctx.accounts.mint.decimals,
        )?;
    }
    Ok(())
}

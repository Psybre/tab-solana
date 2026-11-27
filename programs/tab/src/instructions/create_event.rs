use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::constants::{
    EVENT_SEED, MAX_EVENT_HORIZON_SECS, MAX_FEE_BPS, MAX_SETTLE_DELAY_SECS,
};
use crate::errors::TabError;
use crate::state::Event;

#[derive(Accounts)]
#[instruction(event_id: u64)]
pub struct CreateEvent<'info> {
    #[account(mut)]
    pub organizer: Signer<'info>,

    #[account(
        init,
        payer = organizer,
        space = 8 + Event::INIT_SPACE,
        seeds = [EVENT_SEED, organizer.key().as_ref(), &event_id.to_le_bytes()],
        bump
    )]
    pub event: Account<'info, Event>,

    pub mint: Account<'info, Mint>,

    /// Holds every deposit. Its authority is the Event PDA, so only this
    /// program can move funds out of it.
    #[account(
        init,
        payer = organizer,
        associated_token::mint = mint,
        associated_token::authority = event,
        associated_token::token_program = token_program
    )]
    pub vault: Account<'info, TokenAccount>,

    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

pub fn handle_create_event(
    ctx: Context<CreateEvent>,
    event_id: u64,
    fee_bps: u16,
    end_ts: i64,
    settle_ts: i64,
) -> Result<()> {
    require!(fee_bps <= MAX_FEE_BPS, TabError::FeeTooHigh);
    require!(end_ts < settle_ts, TabError::InvalidTimes);
    // Attendees' only exit is `refund`, which opens at `settle_ts`: keep it close to
    // the end of the event and not far in the future, so deposits cannot be locked.
    let settle_delay = settle_ts
        .checked_sub(end_ts)
        .ok_or(TabError::MathOverflow)?;
    require!(
        settle_delay <= MAX_SETTLE_DELAY_SECS,
        TabError::SettleDelayTooLong
    );
    let latest_end = Clock::get()?
        .unix_timestamp
        .checked_add(MAX_EVENT_HORIZON_SECS)
        .ok_or(TabError::MathOverflow)?;
    require!(end_ts <= latest_end, TabError::EventTooFarAhead);
    // A freeze authority could freeze the vault and block every claim and refund.
    require!(
        ctx.accounts.mint.freeze_authority.is_none(),
        TabError::MintHasFreezeAuthority
    );

    let event = &mut ctx.accounts.event;
    event.organizer = ctx.accounts.organizer.key();
    event.event_id = event_id;
    event.mint = ctx.accounts.mint.key();
    event.vault = ctx.accounts.vault.key();
    event.fee_bps = fee_bps;
    event.end_ts = end_ts;
    event.settle_ts = settle_ts;
    event.bump = ctx.bumps.event;
    Ok(())
}

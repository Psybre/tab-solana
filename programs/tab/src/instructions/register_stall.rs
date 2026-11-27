use anchor_lang::prelude::*;

use crate::constants::{MAX_STALL_NAME_LEN, STALL_SEED};
use crate::errors::TabError;
use crate::state::{Event, Stall};

#[derive(Accounts)]
pub struct RegisterStall<'info> {
    #[account(mut)]
    pub organizer: Signer<'info>,

    #[account(has_one = organizer @ TabError::Unauthorized)]
    pub event: Account<'info, Event>,

    /// CHECK: the stall's wallet. Only its address is used (PDA seed and the
    /// stored `wallet`); the program never reads or writes this account.
    pub wallet: UncheckedAccount<'info>,

    #[account(
        init,
        payer = organizer,
        space = 8 + Stall::INIT_SPACE,
        seeds = [STALL_SEED, event.key().as_ref(), wallet.key().as_ref()],
        bump
    )]
    pub stall: Account<'info, Stall>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_stall(ctx: Context<RegisterStall>, name: String) -> Result<()> {
    require!(name.len() <= MAX_STALL_NAME_LEN, TabError::NameTooLong);

    let stall = &mut ctx.accounts.stall;
    stall.event = ctx.accounts.event.key();
    stall.wallet = ctx.accounts.wallet.key();
    stall.name = name;
    stall.active = true;
    stall.bump = ctx.bumps.stall;
    Ok(())
}

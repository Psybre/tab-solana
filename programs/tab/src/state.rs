use anchor_lang::prelude::*;

use crate::constants::MAX_STALL_NAME_LEN;

/// An event (festival). Owns the vault; the organizer can never withdraw from it.
#[account]
#[derive(InitSpace)]
pub struct Event {
    pub organizer: Pubkey,
    /// Stored (besides being a PDA seed) because the program must rebuild the
    /// Event PDA signer seeds to move funds out of the vault.
    pub event_id: u64,
    pub mint: Pubkey,
    pub vault: Pubkey,
    pub fee_bps: u16,
    pub end_ts: i64,
    pub settle_ts: i64,
    pub bump: u8,
}

/// A stall registered by the organizer.
#[account]
#[derive(InitSpace)]
pub struct Stall {
    pub event: Pubkey,
    pub wallet: Pubkey,
    #[max_len(MAX_STALL_NAME_LEN)]
    pub name: String,
    pub active: bool,
    pub bump: u8,
}

/// An attendee's prepaid tab. `spend_key` signs vouchers; the wallet does not.
#[account]
#[derive(InitSpace)]
pub struct Tab {
    pub event: Pubkey,
    pub owner: Pubkey,
    pub spend_key: Pubkey,
    pub deposited: u64,
    pub claimed_total: u64,
    pub refunded: bool,
    pub bump: u8,
}

/// Highest cumulative amount already paid to one stall for one tab.
#[account]
#[derive(InitSpace)]
pub struct StallClaim {
    pub claimed_cumulative: u64,
    pub bump: u8,
}

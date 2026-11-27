pub mod constants;
pub mod ed25519;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;
pub mod voucher;

use anchor_lang::prelude::*;

pub use constants::*;
pub use instructions::*;
pub use state::*;

// Placeholder ID from the T00 bootstrap. T05 replaces it with the devnet deploy ID.
declare_id!("DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV");

// Entry points only (AGENTS.md section 3). There is deliberately no instruction
// that lets the organizer withdraw from the vault. Never add one.
#[program]
pub mod tab {
    use super::*;

    pub fn create_event(
        ctx: Context<CreateEvent>,
        event_id: u64,
        fee_bps: u16,
        end_ts: i64,
        settle_ts: i64,
    ) -> Result<()> {
        instructions::create_event::handle_create_event(ctx, event_id, fee_bps, end_ts, settle_ts)
    }

    pub fn register_stall(ctx: Context<RegisterStall>, name: String) -> Result<()> {
        instructions::register_stall::handle_register_stall(ctx, name)
    }

    pub fn open_tab(ctx: Context<OpenTab>, amount: u64, spend_key: Pubkey) -> Result<()> {
        instructions::open_tab::handle_open_tab(ctx, amount, spend_key)
    }

    pub fn claim_vouchers<'info>(
        ctx: Context<'info, ClaimVouchers<'info>>,
        entries: Vec<ClaimEntry>,
    ) -> Result<()> {
        instructions::claim_vouchers::handle_claim_vouchers(ctx, entries)
    }

    pub fn refund(ctx: Context<Refund>) -> Result<()> {
        instructions::refund::handle_refund(ctx)
    }
}

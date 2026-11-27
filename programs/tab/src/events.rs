use anchor_lang::prelude::*;

/// Emitted by `claim_vouchers` when a voucher asks for more than the tab has left.
/// The stall is paid what remains; `missing` is the unpaid part (dashboard shows it).
#[event]
pub struct Shortfall {
    pub tab: Pubkey,
    pub stall: Pubkey,
    pub missing: u64,
}

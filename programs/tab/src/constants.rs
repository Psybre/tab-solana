/// PDA seeds. Must match `sdk/pda.ts`.
pub const EVENT_SEED: &[u8] = b"event";
pub const STALL_SEED: &[u8] = b"stall";
pub const TAB_SEED: &[u8] = b"tab";
pub const CLAIM_SEED: &[u8] = b"claim";

/// Maximum festival fee, in basis points (10%).
pub const MAX_FEE_BPS: u16 = 1_000;

/// Maximum stall name length, in bytes.
pub const MAX_STALL_NAME_LEN: usize = 32;

/// PDA seeds. Must match `sdk/pda.ts`.
pub const EVENT_SEED: &[u8] = b"event";
pub const STALL_SEED: &[u8] = b"stall";
pub const TAB_SEED: &[u8] = b"tab";
pub const CLAIM_SEED: &[u8] = b"claim";

/// Maximum festival fee, in basis points (10%).
pub const MAX_FEE_BPS: u16 = 1_000;

/// Maximum stall name length, in bytes.
pub const MAX_STALL_NAME_LEN: usize = 32;

/// Attendees can only get their leftover back after `settle_ts`, so it must not be
/// far after the event ends: at most 7 days between `end_ts` and `settle_ts`.
pub const MAX_SETTLE_DELAY_SECS: i64 = 7 * 24 * 60 * 60;

/// `end_ts` can be at most 30 days after the creation time (catches typos such as
/// a timestamp in milliseconds).
pub const MAX_EVENT_HORIZON_SECS: i64 = 30 * 24 * 60 * 60;

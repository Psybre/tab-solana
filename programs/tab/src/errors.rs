use anchor_lang::prelude::*;

#[error_code]
pub enum TabError {
    #[msg("fee_bps must be at most 1000")]
    FeeTooHigh,
    #[msg("end_ts must be earlier than settle_ts")]
    InvalidTimes,
    #[msg("stall name is longer than 32 bytes")]
    NameTooLong,
    #[msg("amount must be greater than zero")]
    ZeroAmount,
    #[msg("the event has already reached settle_ts")]
    EventSettled,
    #[msg("settle_ts has not been reached yet")]
    SettleTimeNotReached,
    #[msg("the tab was already refunded")]
    AlreadyRefunded,
    #[msg("only the event organizer can do this")]
    Unauthorized,
    #[msg("token account does not match the event mint")]
    InvalidMint,
    #[msg("token account does not match the event vault")]
    InvalidVault,
    #[msg("arithmetic overflow")]
    MathOverflow,
    // claim_vouchers (new codes appended so earlier codes keep their numbers)
    #[msg("the instruction before claim_vouchers must be an Ed25519 program instruction")]
    MissingEd25519Instruction,
    #[msg("claim_vouchers cannot be called through CPI")]
    CpiNotAllowed,
    #[msg("Ed25519 instruction data is malformed")]
    InvalidEd25519Data,
    #[msg("Ed25519 offsets must point inside the same instruction (index u16::MAX)")]
    Ed25519DataNotInline,
    #[msg("number of signatures does not match number of vouchers")]
    SignatureCountMismatch,
    #[msg("voucher was not signed by the tab's spend key")]
    WrongSpendKey,
    #[msg("signed message does not match the voucher")]
    VoucherMismatch,
    #[msg("voucher cumulative amount is not above what was already claimed")]
    NothingToClaim,
    #[msg("claim_vouchers needs at least one voucher")]
    EmptyBatch,
    #[msg("remaining accounts must be (tab, stall_claim) pairs, one per voucher")]
    InvalidRemainingAccounts,
    #[msg("the same tab appears twice in one batch")]
    DuplicateTab,
    #[msg("tab account is invalid or belongs to another event")]
    InvalidTab,
    #[msg("stall claim account address is wrong")]
    InvalidStallClaim,
    #[msg("account must be writable")]
    AccountNotWritable,
    #[msg("stall is not active")]
    StallInactive,
    // create_event limits (appended so earlier codes keep their numbers)
    #[msg("settle_ts must be at most 7 days after end_ts")]
    SettleDelayTooLong,
    #[msg("end_ts must be at most 30 days from now")]
    EventTooFarAhead,
    #[msg("the mint has a freeze authority, which could lock the vault")]
    MintHasFreezeAuthority,
}

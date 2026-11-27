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
}

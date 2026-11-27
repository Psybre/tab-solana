//! Ed25519 instruction introspection for `claim_vouchers` (AGENTS.md 4.4, checks 1, 2, 5).
//!
//! The Ed25519 precompile verifies every signature in its instruction before our
//! program runs; if any is invalid the whole transaction fails. What it does NOT
//! check is *what* was signed or by *whom*. This module reads that instruction from
//! the instructions sysvar and returns, per signature, the public key and the
//! message the precompile verified, so the caller can compare them with the Tab's
//! `spend_key` and the voucher it rebuilds.

use anchor_lang::prelude::*;
use anchor_lang::solana_program::instruction::{get_stack_height, Instruction};
use solana_instructions_sysvar::{load_current_index_checked, load_instruction_at_checked};
use solana_sdk_ids::ed25519_program;

use crate::errors::TabError;

/// Data layout of the Ed25519 precompile instruction (same as `@solana/web3.js`
/// `Ed25519Program`): `num_signatures: u8`, `padding: u8`, then one 14-byte offsets
/// record per signature (seven little-endian u16), then the bytes they point to.
const SIGNATURE_OFFSETS_START: usize = 2;
const SIGNATURE_OFFSETS_SIZE: usize = 14;
const PUBKEY_LEN: usize = 32;

/// Offsets record instruction index meaning "inside this same Ed25519 instruction".
pub const SAME_INSTRUCTION: u16 = u16::MAX;

/// Stack height of a top-level (non-CPI) instruction, per `get_stack_height` docs.
const TRANSACTION_LEVEL_STACK_HEIGHT: usize = 1;

/// One signature already verified by the precompile.
pub struct VerifiedSignature<'a> {
    pub pubkey: Pubkey,
    pub message: &'a [u8],
}

/// Check 1: returns the instruction immediately before the current one, which must
/// belong to the Ed25519 program. The current instruction must be top-level: under
/// CPI the sysvar's "current" index is the caller's, so "the one before" would not
/// be ours.
pub fn load_previous_ed25519_instruction(instructions_sysvar: &AccountInfo) -> Result<Instruction> {
    require!(
        get_stack_height() == TRANSACTION_LEVEL_STACK_HEIGHT,
        TabError::CpiNotAllowed
    );
    let current = load_current_index_checked(instructions_sysvar)?;
    require!(current > 0, TabError::MissingEd25519Instruction);
    let ix = load_instruction_at_checked(usize::from(current - 1), instructions_sysvar)?;
    require!(
        ix.program_id == ed25519_program::ID,
        TabError::MissingEd25519Instruction
    );
    Ok(ix)
}

/// Check 2 (and the data for checks 3, 4, 5): parses the precompile data and returns
/// signature i's (pubkey, message) in order. Every offsets record must point inside
/// this same instruction (`u16::MAX`); otherwise a signature over some other
/// instruction's bytes could be passed off as verified.
pub fn parse_verified_signatures(data: &[u8]) -> Result<Vec<VerifiedSignature<'_>>> {
    let count = usize::from(*data.first().ok_or(TabError::InvalidEd25519Data)?);
    let mut out = Vec::with_capacity(count);
    for i in 0..count {
        let start = SIGNATURE_OFFSETS_START + i * SIGNATURE_OFFSETS_SIZE;
        let rec = data
            .get(start..start + SIGNATURE_OFFSETS_SIZE)
            .ok_or(TabError::InvalidEd25519Data)?;
        let field = |at: usize| u16::from_le_bytes([rec[at], rec[at + 1]]);
        // rec[0..2] is signature_offset: the precompile already used it to verify.
        let signature_ix = field(2);
        let pubkey_offset = usize::from(field(4));
        let pubkey_ix = field(6);
        let message_offset = usize::from(field(8));
        let message_size = usize::from(field(10));
        let message_ix = field(12);

        require!(
            signature_ix == SAME_INSTRUCTION
                && pubkey_ix == SAME_INSTRUCTION
                && message_ix == SAME_INSTRUCTION,
            TabError::Ed25519DataNotInline
        );

        let pubkey: [u8; PUBKEY_LEN] = data
            .get(pubkey_offset..pubkey_offset + PUBKEY_LEN)
            .ok_or(TabError::InvalidEd25519Data)?
            .try_into()
            .map_err(|_| TabError::InvalidEd25519Data)?;
        let message = data
            .get(message_offset..message_offset + message_size)
            .ok_or(TabError::InvalidEd25519Data)?;

        out.push(VerifiedSignature {
            pubkey: Pubkey::new_from_array(pubkey),
            message,
        });
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Builds precompile data the way web3.js does, generalised to n signatures.
    fn build(entries: &[([u8; 32], Vec<u8>)], index: u16) -> Vec<u8> {
        let n = entries.len();
        let header = SIGNATURE_OFFSETS_START + n * SIGNATURE_OFFSETS_SIZE;
        let mut data = vec![0u8; header];
        data[0] = n as u8;
        for (i, (pk, msg)) in entries.iter().enumerate() {
            let pk_off = data.len();
            data.extend_from_slice(pk);
            let sig_off = data.len();
            data.extend_from_slice(&[0u8; 64]);
            let msg_off = data.len();
            data.extend_from_slice(msg);
            let rec = SIGNATURE_OFFSETS_START + i * SIGNATURE_OFFSETS_SIZE;
            for (k, v) in [sig_off as u16, index, pk_off as u16, index, msg_off as u16, msg.len() as u16, index]
                .iter()
                .enumerate()
            {
                data[rec + 2 * k..rec + 2 * k + 2].copy_from_slice(&v.to_le_bytes());
            }
        }
        data
    }

    #[test]
    fn parses_inline_signatures_in_order() {
        let data = build(&[([7; 32], vec![1, 2, 3]), ([9; 32], vec![4; 108])], SAME_INSTRUCTION);
        let sigs = parse_verified_signatures(&data).unwrap();
        assert_eq!(sigs.len(), 2);
        assert_eq!(sigs[0].pubkey, Pubkey::new_from_array([7; 32]));
        assert_eq!(sigs[0].message, &[1, 2, 3]);
        assert_eq!(sigs[1].pubkey, Pubkey::new_from_array([9; 32]));
        assert_eq!(sigs[1].message, &[4; 108][..]);
    }

    #[test]
    fn rejects_offsets_pointing_to_another_instruction() {
        let data = build(&[([7; 32], vec![1, 2, 3])], 0);
        assert!(parse_verified_signatures(&data).is_err());
    }

    #[test]
    fn rejects_out_of_bounds_and_empty_data() {
        let mut data = build(&[([7; 32], vec![1, 2, 3])], SAME_INSTRUCTION);
        data.truncate(data.len() - 1);
        assert!(parse_verified_signatures(&data).is_err());
        assert!(parse_verified_signatures(&[]).is_err());
        assert!(parse_verified_signatures(&[1, 0]).is_err());
    }
}

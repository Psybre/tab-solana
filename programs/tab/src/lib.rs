use anchor_lang::prelude::*;

// Placeholder ID from the T00 bootstrap. T05 replaces it with the devnet deploy ID.
declare_id!("DCBHdiSrF1nxZS84hFKG4J5MVb6X7Hp5WoYev9skMQZV");

// Entry points only (AGENTS.md section 3). T02 and T03 add the instructions.
#[program]
pub mod tab {}

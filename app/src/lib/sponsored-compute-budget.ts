import { ComputeBudgetProgram, type TransactionInstruction } from "@solana/web3.js";

/** Modest limit that covers open_tab (plus an ATA create) with headroom. */
export const SPONSORED_CU_LIMIT = 200_000;

/**
 * 1,000 microLamports per CU. At 200k CU this is 200 lamports
 * (0.0000002 SOL) of priority fee. Set explicitly so Phantom does not
 * inject its own, often much higher, fee: Phantom only adds priority
 * fees when the transaction has no signatures and no compute-budget
 * price or limit instructions.
 * https://docs.phantom.com/developer-powertools/solana-priority-fees
 */
export const SPONSORED_CU_PRICE_MICRO_LAMPORTS = 1_000;

/** Prepends a compute-unit limit and price unless the caller already set one. */
export function withSponsoredComputeBudget(
  instructions: TransactionInstruction[],
): TransactionInstruction[] {
  const hasBudget = instructions.some((ix) => ix.programId.equals(ComputeBudgetProgram.programId));
  if (hasBudget) return instructions;
  return [
    ComputeBudgetProgram.setComputeUnitLimit({ units: SPONSORED_CU_LIMIT }),
    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: SPONSORED_CU_PRICE_MICRO_LAMPORTS }),
    ...instructions,
  ];
}

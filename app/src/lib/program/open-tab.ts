import { BN } from "@anchor-lang/core";
import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  SystemProgram,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { findTabPda } from "@tab/sdk";
import type { EventAccount } from "./accounts";
import type { TabProgram } from "./tab-program";

export interface OpenTabParams {
  event: EventAccount;
  owner: PublicKey;
  spendKey: PublicKey;
  amount: bigint;
  /** Pays the Tab rent: the attendee, or the sponsor (api/sponsor). Defaults to `owner`. */
  payer?: PublicKey;
}

/** The attendee signs the deposit; `payer` (the attendee unless sponsored) pays the Tab rent. */
export function buildOpenTabInstruction(
  program: TabProgram,
  { event, owner, spendKey, amount, payer = owner }: OpenTabParams,
): Promise<TransactionInstruction> {
  const [tab] = findTabPda(program.programId, event.address, owner);
  return program.methods
    .openTab(new BN(amount.toString()), spendKey)
    .accountsStrict({
      payer,
      owner,
      event: event.address,
      mint: event.mint,
      vault: event.vault,
      ownerToken: getAssociatedTokenAddressSync(event.mint, owner),
      tab,
      tokenProgram: TOKEN_PROGRAM_ID,
      systemProgram: SystemProgram.programId,
    })
    .instruction();
}

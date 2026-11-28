import { BN } from "@anchor-lang/core";
import { encodeVoucher, findStallClaimPda } from "@tab/sdk";
import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  SystemProgram,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import type { EventAccount, StallAccount } from "./accounts";
import { buildEd25519Instruction } from "./ed25519";
import type { TabProgram } from "./tab-program";

export interface ClaimableVoucher {
  tab: PublicKey;
  /** The tab's key that signed the voucher. */
  spendKey: PublicKey;
  cumulativeAmount: bigint;
  signature: Uint8Array;
}

export interface ClaimTarget {
  event: EventAccount;
  stall: StallAccount;
}

/** The accounts every claim of this stall uses, whatever the vouchers are. */
export function claimAccounts({ event, stall }: ClaimTarget) {
  return {
    wallet: stall.wallet,
    event: event.address,
    stall: stall.address,
    mint: event.mint,
    vault: event.vault,
    stallToken: getAssociatedTokenAddressSync(event.mint, stall.wallet),
    organizerToken: getAssociatedTokenAddressSync(event.mint, event.organizer),
    instructions: SYSVAR_INSTRUCTIONS_PUBKEY,
    tokenProgram: TOKEN_PROGRAM_ID,
    systemProgram: SystemProgram.programId,
  };
}

/** Each voucher's `(tab, StallClaim)` pair, in the order the program expects. */
export function voucherAccounts(
  programId: PublicKey,
  stall: PublicKey,
  tab: PublicKey,
): [tab: PublicKey, stallClaim: PublicKey] {
  return [tab, findStallClaimPda(programId, tab, stall)[0]];
}

/**
 * Returns `[Ed25519 verification, claim_vouchers]`. They must stay adjacent: the
 * program reads the instruction right before its own.
 */
export async function buildClaimInstructions(
  program: TabProgram,
  target: ClaimTarget,
  vouchers: ClaimableVoucher[],
): Promise<TransactionInstruction[]> {
  const { event, stall } = target;
  const verification = buildEd25519Instruction(
    vouchers.map((voucher) => ({
      publicKey: voucher.spendKey.toBytes(),
      signature: voucher.signature,
      message: encodeVoucher({
        event: event.address,
        stall: stall.address,
        tab: voucher.tab,
        cumulativeAmount: voucher.cumulativeAmount,
      }),
    })),
  );

  const claim = await program.methods
    .claimVouchers(
      vouchers.map((voucher) => ({
        cumulativeAmount: new BN(voucher.cumulativeAmount.toString()),
      })),
    )
    .accountsStrict(claimAccounts(target))
    .remainingAccounts(
      vouchers.flatMap((voucher) =>
        voucherAccounts(program.programId, stall.address, voucher.tab).map(
          (pubkey) => ({ pubkey, isSigner: false, isWritable: true }),
        ),
      ),
    )
    .instruction();

  return [verification, claim];
}

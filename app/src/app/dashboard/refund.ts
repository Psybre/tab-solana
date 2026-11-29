import {
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  PublicKey,
  Transaction,
  type Connection,
  type TransactionInstruction,
} from "@solana/web3.js";
import { Buffer } from "buffer";
import { waitForConfirmation } from "../../lib/confirm-signature";
import { createTabProgram, type TabProgram } from "../../lib/program/tab-program";
import { fetchSponsorFeePayer } from "../../lib/sponsor";
import { withSponsoredComputeBudget } from "../../lib/sponsored-compute-budget";
import { withTimeout } from "../../lib/with-timeout";

export interface RefundTarget {
  event: PublicKey;
  mint: PublicKey;
  vault: PublicKey;
  tab: PublicKey;
  owner: PublicKey;
}

/** Formats a remaining duration in seconds as a compact live countdown. */
export function formatCountdown(secondsRemaining: number): string {
  const total = Math.max(0, Math.floor(secondsRemaining));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3_600);
  const minutes = Math.floor((total % 3_600) / 60);
  const seconds = total % 60;

  const pad = (n: number) => n.toString().padStart(2, "0");
  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m`;
  }
  if (hours > 0) {
    return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(minutes)}m ${pad(seconds)}s`;
}

export function buildRefundInstruction(
  program: TabProgram,
  caller: PublicKey,
  target: RefundTarget,
): Promise<TransactionInstruction> {
  return program.methods
    .refund()
    .accountsStrict({
      caller,
      event: target.event,
      mint: target.mint,
      vault: target.vault,
      tab: target.tab,
      ownerToken: getAssociatedTokenAddressSync(target.mint, target.owner),
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();
}

/**
 * Triggers a permissionless `refund` through `/api/sponsor` (0 SOL, no wallet
 * connection needed). The program strictly sends `deposited - claimed_total`
 * to `tab.owner`'s token account.
 */
export async function triggerSponsoredRefund(
  connection: Connection,
  programId: PublicKey,
  target: RefundTarget,
  baseFetch: typeof fetch = fetch,
): Promise<string> {
  const feePayer = await fetchSponsorFeePayer(baseFetch);
  if (!feePayer) {
    throw new Error(
      "Sponsor is not configured on this server; cannot run gasless refund.",
    );
  }

  const program = createTabProgram(connection, programId);
  const ix = await buildRefundInstruction(program, feePayer, target);
  const latest = await withTimeout(connection.getLatestBlockhash("confirmed"));
  const tx = new Transaction({
    feePayer,
    blockhash: latest.blockhash,
    lastValidBlockHeight: latest.lastValidBlockHeight,
  }).add(...withSponsoredComputeBudget([ix]));

  const serialized = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });

  const response = await baseFetch("/api/sponsor", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      transaction: Buffer.from(serialized).toString("base64"),
    }),
  });

  if (!response.ok) {
    let message = `Refund failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // non-JSON error
    }
    throw new Error(message);
  }

  const body = (await response.json()) as {
    signature?: string;
    confirmed?: boolean;
  };
  if (!body.signature) {
    throw new Error("Sponsor did not return a transaction signature.");
  }
  if (!body.confirmed) {
    await waitForConfirmation(
      connection,
      body.signature,
      latest.lastValidBlockHeight,
    );
  }
  return body.signature;
}

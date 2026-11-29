import type { WalletContextState } from "@solana/wallet-adapter-react";
import { Buffer } from "buffer";
import {
  PublicKey,
  Transaction,
  type Connection,
  type TransactionInstruction,
} from "@solana/web3.js";
import { waitForConfirmation } from "./confirm-signature";
import { withSponsoredComputeBudget } from "./sponsored-compute-budget";
import { withTimeout } from "./with-timeout";

// Client side of app/src/app/api/sponsor: the sponsor pays the network fee and the
// Tab rent, so an attendee with 0 SOL can deposit.

export type SignTransaction = NonNullable<WalletContextState["signTransaction"]>;

/** The sponsor's fee payer, or null when this deployment has no sponsor configured. */
export async function fetchSponsorFeePayer(
  baseFetch: typeof fetch = fetch,
): Promise<PublicKey | null> {
  try {
    const response = await withTimeout(baseFetch("/api/sponsor"));
    if (!response.ok) return null;
    const body = (await response.json()) as { feePayer?: string };
    return body.feePayer ? new PublicKey(body.feePayer) : null;
  } catch {
    return null;
  }
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    if (body.error) return body.error;
  } catch {
    // not JSON
  }
  return `The sponsor did not answer (${response.status}). Try again.`;
}

/**
 * The wallet signs first (Phantom asks for that), then the sponsor checks,
 * co-signs as fee payer and sends. Waits until the cluster confirms.
 */
export async function sendSponsored(
  connection: Connection,
  signTransaction: SignTransaction,
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
  baseFetch: typeof fetch = fetch,
): Promise<string> {
  const latest = await withTimeout(connection.getLatestBlockhash());
  const unsigned = new Transaction({ feePayer, ...latest }).add(
    ...withSponsoredComputeBudget(instructions),
  );
  // No timeout here: the person may take their time approving in the wallet.
  const signed = await signTransaction(unsigned);
  const serialized = signed.serialize({ requireAllSignatures: false, verifySignatures: false });

  const response = await baseFetch("/api/sponsor", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ transaction: Buffer.from(serialized).toString("base64") }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const { signature } = (await response.json()) as { signature?: string };
  if (!signature) throw new Error("The sponsor did not send the transaction. Try again.");

  await waitForConfirmation(connection, signature, latest.lastValidBlockHeight);
  return signature;
}

/** Asks api/faucet for test USDC for `wallet`. Resolves once the mint is confirmed. */
export async function requestTestUsdc(
  wallet: PublicKey,
  baseFetch: typeof fetch = fetch,
): Promise<{ signature: string; amount: bigint }> {
  const response = await baseFetch("/api/faucet", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wallet: wallet.toBase58() }),
  });
  if (!response.ok) throw new Error(await errorMessage(response));
  const body = (await response.json()) as { signature: string; amount: string };
  return { signature: body.signature, amount: BigInt(body.amount) };
}

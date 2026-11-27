/**
 * Waits for a sent transaction by polling over HTTP. web3.js's
 * `confirmTransaction` can wait forever once the network drops.
 */
import type { Connection } from "@solana/web3.js";
import { withTimeout } from "./with-timeout";

export type ConfirmationSource = Pick<
  Connection,
  "getSignatureStatuses" | "getBlockHeight"
>;

/** The transaction may or may not have been applied: do not call it failed. */
export class UnconfirmedTransactionError extends Error {
  constructor(readonly signature: string) {
    super(
      "The transaction was sent but could not be confirmed. It may still succeed: check again when you have signal.",
    );
    this.name = "UnconfirmedTransactionError";
  }
}

export interface ConfirmationOptions {
  timeoutMs?: number;
  pollMs?: number;
}

/** `undefined` means the request failed, which says nothing about the result. */
async function attempt<T>(request: Promise<T>, timeoutMs: number) {
  try {
    return await withTimeout(request, timeoutMs);
  } catch {
    return undefined;
  }
}

export async function waitForConfirmation(
  source: ConfirmationSource,
  signature: string,
  lastValidBlockHeight: number,
  { timeoutMs = 60_000, pollMs = 1_000 }: ConfirmationOptions = {},
): Promise<void> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const requestTimeout = Math.min(6_000, timeoutMs);
    // Height first: a status read afterwards that is still unknown is final.
    const height = await attempt(
      source.getBlockHeight("confirmed"),
      requestTimeout,
    );
    const statuses = await attempt(
      source.getSignatureStatuses([signature]),
      requestTimeout,
    );
    const status = statuses?.value[0];

    if (status?.err) {
      throw new Error(`The transaction failed: ${JSON.stringify(status.err)}`);
    }
    if (
      status?.confirmationStatus === "confirmed" ||
      status?.confirmationStatus === "finalized"
    ) {
      return;
    }
    const isUnknown = statuses !== undefined && !status;
    if (isUnknown && height !== undefined && height > lastValidBlockHeight) {
      throw new Error("The transaction expired and was not applied. Try again.");
    }
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }

  throw new UnconfirmedTransactionError(signature);
}

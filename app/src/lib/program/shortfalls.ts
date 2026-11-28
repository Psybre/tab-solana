import { EventParser, type BN } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import { withTimeout } from "../with-timeout";
import type { TabProgram } from "./tab-program";

/** Part of a voucher the program could not pay because the tab ran short. */
export interface Shortfall {
  tab: PublicKey;
  missing: bigint;
}

export function parseShortfalls(
  program: TabProgram,
  logs: string[],
): Shortfall[] {
  const parser = new EventParser(program.programId, program.coder);
  return [...parser.parseLogs(logs)]
    .filter((event) => event.name === "shortfall")
    .map((event) => {
      const data = event.data as { tab: PublicKey; missing: BN };
      return { tab: data.tab, missing: BigInt(data.missing.toString()) };
    });
}

/**
 * Shortfalls of a confirmed claim. `null` means the logs could not be read, so
 * nobody knows whether everything was paid.
 */
export async function readShortfalls(
  program: TabProgram,
  signature: string,
): Promise<Shortfall[] | null> {
  try {
    const transaction = await withTimeout(
      program.provider.connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      }),
    );
    const logs = transaction?.meta?.logMessages;
    return logs ? parseShortfalls(program, logs) : null;
  } catch {
    return null;
  }
}

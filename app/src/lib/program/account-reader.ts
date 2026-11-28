/** Reads program accounts, remembering the last copy for offline use. */
import { Buffer } from "buffer";
import type { Connection, PublicKey } from "@solana/web3.js";
import { readJson, writeJson, type KeyValueStore } from "../json-store";
import { withTimeout } from "../with-timeout";

export interface AccountReader {
  connection: Pick<Connection, "getAccountInfo">;
  store: KeyValueStore;
  isOffline: () => boolean;
  programId: PublicKey;
  timeoutMs?: number;
}

/** The network cannot be reached and this phone has no saved copy. */
export class AccountUnavailableError extends Error {
  constructor() {
    super("No connection, and this phone has no saved copy of the data yet.");
    this.name = "AccountUnavailableError";
  }
}

async function fetchProgramAccount(
  reader: AccountReader,
  address: PublicKey,
): Promise<Buffer | null> {
  const info = await withTimeout(
    reader.connection.getAccountInfo(address),
    reader.timeoutMs,
  );
  return info?.owner.equals(reader.programId) ? Buffer.from(info.data) : null;
}

function remember(store: KeyValueStore, key: string, data: Buffer): void {
  try {
    writeJson(store, key, data.toString("base64"));
  } catch {
    // Only the offline copy is lost; the fresh data is still good to use.
  }
}

/**
 * Returns the account data, or `null` if the program has no such account.
 * Falls back to the saved copy when the network fails.
 *
 * Only accounts that exist are saved. The program never closes accounts, so a
 * saved copy outranks a "not found" from a lagging node, and an old "not found"
 * is never served offline.
 */
export async function readProgramAccount(
  reader: AccountReader,
  address: PublicKey,
): Promise<Buffer | null> {
  const key = `tab:account:${address.toBase58()}`;
  let missingOnline = false;

  if (!reader.isOffline()) {
    const fetched = await fetchProgramAccount(reader, address).catch(
      () => undefined,
    );
    if (fetched) {
      remember(reader.store, key, fetched);
      return fetched;
    }
    missingOnline = fetched === null;
  }

  const saved = readJson(reader.store, key, (value) =>
    Buffer.from(value as string, "base64"),
  );
  if (saved) {
    return saved;
  }
  if (missingOnline) {
    return null;
  }
  throw new AccountUnavailableError();
}

/**
 * Reads until a just-created account shows up, so that it gets saved before the
 * signal can drop. Best effort: gives up quietly.
 */
export async function waitForAccount(
  reader: AccountReader,
  address: PublicKey,
  { attempts = 5, delayMs = 1_000 } = {},
): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const data = await readProgramAccount(reader, address).catch(() => null);
    if (data) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
}

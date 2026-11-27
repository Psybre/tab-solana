/** Reads program accounts, remembering the last copy for offline use. */
import { Buffer } from "buffer";
import type { Connection, PublicKey } from "@solana/web3.js";
import { readJson, writeJson, type KeyValueStore } from "../json-store";

/** A flaky festival network must not leave the screen waiting forever. */
const DEFAULT_TIMEOUT_MS = 6_000;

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

interface CachedAccount {
  /** Base64, or `null` when the account did not exist. */
  data: string | null;
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("The network request timed out.")),
      timeoutMs,
    );
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

async function fetchProgramAccount(
  reader: AccountReader,
  address: PublicKey,
): Promise<Buffer | null> {
  const info = await withTimeout(
    reader.connection.getAccountInfo(address),
    reader.timeoutMs ?? DEFAULT_TIMEOUT_MS,
  );
  return info?.owner.equals(reader.programId) ? Buffer.from(info.data) : null;
}

/**
 * Returns the account data, or `null` if the program has no such account.
 * Falls back to the saved copy when the network fails.
 */
export async function readProgramAccount(
  reader: AccountReader,
  address: PublicKey,
): Promise<Buffer | null> {
  const key = `tab:account:${address.toBase58()}`;

  if (!reader.isOffline()) {
    let data: Buffer | null | undefined;
    try {
      data = await fetchProgramAccount(reader, address);
    } catch {
      data = undefined;
    }
    if (data !== undefined) {
      writeJson(reader.store, key, {
        data: data?.toString("base64") ?? null,
      } satisfies CachedAccount);
      return data;
    }
  }

  const cached = readJson(reader.store, key, (value) => value as CachedAccount);
  if (!cached) {
    throw new AccountUnavailableError();
  }
  return cached.data === null ? null : Buffer.from(cached.data, "base64");
}

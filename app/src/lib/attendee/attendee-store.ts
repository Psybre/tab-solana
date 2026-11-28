/** What the attendee's phone must remember: the spend key and what it signed. */
import { Keypair, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { readJson, writeJson, type KeyValueStore } from "../json-store";

/** One tab exists per program, event and owner. */
export interface TabScope {
  program: PublicKey;
  event: PublicKey;
  owner: PublicKey;
}

/** The latest voucher signed for one stall. */
export interface StallPayment {
  stall: PublicKey;
  stallName: string;
  /** Total ever signed for this stall; the voucher's `cum`. */
  cumulativeAmount: bigint;
  lastAmount: bigint;
  signature: Uint8Array;
}

/** Latest payment per stall, keyed by the stall address in base58. */
export type PaymentLedger = ReadonlyMap<string, StallPayment>;

function storageKey(kind: "spend-key" | "ledger", scope: TabScope): string {
  const { program, event, owner } = scope;
  return `tab:${kind}:${program.toBase58()}:${event.toBase58()}:${owner.toBase58()}`;
}

export function loadSpendKey(
  store: KeyValueStore,
  scope: TabScope,
): Keypair | null {
  return readJson(store, storageKey("spend-key", scope), (value) =>
    Keypair.fromSecretKey(bs58.decode(value as string)),
  );
}

/**
 * Returns the saved spend key, creating it only if there is none. It is never
 * replaced: a deposit that is still pending may already carry it.
 */
export function getOrCreateSpendKey(
  store: KeyValueStore,
  scope: TabScope,
): Keypair {
  const saved = loadSpendKey(store, scope);
  if (saved) {
    return saved;
  }
  const spendKey = Keypair.generate();
  writeJson(
    store,
    storageKey("spend-key", scope),
    bs58.encode(spendKey.secretKey),
  );
  return spendKey;
}

interface StoredPayment {
  stall: string;
  stallName: string;
  cumulativeAmount: string;
  lastAmount: string;
  signature: string;
}

function decodePayment(stored: StoredPayment): StallPayment {
  return {
    stall: new PublicKey(stored.stall),
    stallName: stored.stallName,
    cumulativeAmount: BigInt(stored.cumulativeAmount),
    lastAmount: BigInt(stored.lastAmount),
    signature: bs58.decode(stored.signature),
  };
}

function encodePayment(payment: StallPayment): StoredPayment {
  return {
    stall: payment.stall.toBase58(),
    stallName: payment.stallName,
    cumulativeAmount: payment.cumulativeAmount.toString(),
    lastAmount: payment.lastAmount.toString(),
    signature: bs58.encode(payment.signature),
  };
}

export function loadLedger(
  store: KeyValueStore,
  scope: TabScope,
): PaymentLedger {
  const payments =
    readJson(store, storageKey("ledger", scope), (value) =>
      (value as StoredPayment[]).map(decodePayment),
    ) ?? [];
  return new Map(
    payments.map((payment) => [payment.stall.toBase58(), payment]),
  );
}

export function savePayment(
  store: KeyValueStore,
  scope: TabScope,
  payment: StallPayment,
): void {
  const ledger = new Map(loadLedger(store, scope));
  ledger.set(payment.stall.toBase58(), payment);
  writeJson(
    store,
    storageKey("ledger", scope),
    [...ledger.values()].map(encodePayment),
  );
}

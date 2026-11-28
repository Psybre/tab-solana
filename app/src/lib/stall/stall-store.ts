/**
 * What the stall's phone must remember: the tabs it preloaded, the latest
 * voucher it accepted from each, and its settings.
 */
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";
import { readJson, writeJson, type KeyValueStore } from "../json-store";

export interface StallScope {
  program: PublicKey;
  event: PublicKey;
  stall: PublicKey;
}

/** A tab as the chain showed it when this stall last had a connection. */
export interface PreloadedTab {
  tab: PublicKey;
  spendKey: PublicKey;
  deposited: bigint;
  /** Claimed by all stalls together. */
  claimedTotal: bigint;
  /** This stall's `StallClaim.claimed_cumulative`. */
  stallClaimed: bigint;
  refunded: boolean;
}

/** Preloaded tabs keyed by tab address in base58. */
export interface TabSnapshot {
  /** Unix seconds of the last successful update. */
  fetchedAt: number;
  tabs: ReadonlyMap<string, PreloadedTab>;
}

/** The newest voucher of one tab; older ones are worth nothing. */
export interface HeldVoucher {
  tab: PublicKey;
  cumulativeAmount: bigint;
  signature: Uint8Array;
}

export type VoucherBook = ReadonlyMap<string, HeldVoucher>;

/** 50 USDC of unclaimed vouchers per tab. */
export const DEFAULT_OFFLINE_CAP = 50_000_000n;

type Kind = "snapshot" | "vouchers" | "offline-cap" | "lookup-table";

function storageKey(kind: Kind, { program, event, stall }: StallScope) {
  return `tab:stall:${kind}:${program.toBase58()}:${event.toBase58()}:${stall.toBase58()}`;
}

interface StoredSnapshot {
  fetchedAt: number;
  tabs: Record<keyof PreloadedTab, string | boolean>[];
}

export function loadSnapshot(
  store: KeyValueStore,
  scope: StallScope,
): TabSnapshot | null {
  return readJson(store, storageKey("snapshot", scope), (value) => {
    const { fetchedAt, tabs } = value as StoredSnapshot;
    return {
      fetchedAt,
      tabs: new Map(
        tabs.map((stored) => [
          stored.tab as string,
          {
            tab: new PublicKey(stored.tab as string),
            spendKey: new PublicKey(stored.spendKey as string),
            deposited: BigInt(stored.deposited),
            claimedTotal: BigInt(stored.claimedTotal),
            stallClaimed: BigInt(stored.stallClaimed),
            refunded: stored.refunded === true,
          },
        ]),
      ),
    };
  });
}

export function saveSnapshot(
  store: KeyValueStore,
  scope: StallScope,
  snapshot: TabSnapshot,
): void {
  writeJson(store, storageKey("snapshot", scope), {
    fetchedAt: snapshot.fetchedAt,
    tabs: [...snapshot.tabs.values()].map((tab) => ({
      tab: tab.tab.toBase58(),
      spendKey: tab.spendKey.toBase58(),
      deposited: tab.deposited.toString(),
      claimedTotal: tab.claimedTotal.toString(),
      stallClaimed: tab.stallClaimed.toString(),
      refunded: tab.refunded,
    })),
  } satisfies StoredSnapshot);
}

interface StoredVoucher {
  tab: string;
  cumulativeAmount: string;
  signature: string;
}

export function loadVoucherBook(
  store: KeyValueStore,
  scope: StallScope,
): VoucherBook {
  const vouchers =
    readJson(store, storageKey("vouchers", scope), (value) =>
      (value as StoredVoucher[]).map((stored) => ({
        tab: new PublicKey(stored.tab),
        cumulativeAmount: BigInt(stored.cumulativeAmount),
        signature: bs58.decode(stored.signature),
      })),
    ) ?? [];
  return new Map(vouchers.map((voucher) => [voucher.tab.toBase58(), voucher]));
}

export function saveVoucher(
  store: KeyValueStore,
  scope: StallScope,
  voucher: HeldVoucher,
): void {
  const book = new Map(loadVoucherBook(store, scope));
  book.set(voucher.tab.toBase58(), voucher);
  writeJson(
    store,
    storageKey("vouchers", scope),
    [...book.values()].map(
      (held): StoredVoucher => ({
        tab: held.tab.toBase58(),
        cumulativeAmount: held.cumulativeAmount.toString(),
        signature: bs58.encode(held.signature),
      }),
    ),
  );
}

export function loadOfflineCap(
  store: KeyValueStore,
  scope: StallScope,
): bigint {
  return (
    readJson(store, storageKey("offline-cap", scope), (value) =>
      BigInt(value as string),
    ) ?? DEFAULT_OFFLINE_CAP
  );
}

export function saveOfflineCap(
  store: KeyValueStore,
  scope: StallScope,
  cap: bigint,
): void {
  writeJson(store, storageKey("offline-cap", scope), cap.toString());
}

export function loadLookupTableAddress(
  store: KeyValueStore,
  scope: StallScope,
): PublicKey | null {
  return readJson(
    store,
    storageKey("lookup-table", scope),
    (value) => new PublicKey(value as string),
  );
}

export function saveLookupTableAddress(
  store: KeyValueStore,
  scope: StallScope,
  address: PublicKey,
): void {
  writeJson(store, storageKey("lookup-table", scope), address.toBase58());
}

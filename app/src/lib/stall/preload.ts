/** Downloads, while online, what the stall needs to verify vouchers offline. */
import type { Connection, PublicKey } from "@solana/web3.js";
import type { KeyValueStore } from "../json-store";
import { decodeStallClaim, decodeTab } from "../program/accounts";
import { voucherAccounts } from "../program/claim-vouchers";
import type { TabProgram } from "../program/tab-program";
import { withTimeout } from "../with-timeout";
import {
  loadSnapshot,
  saveSnapshot,
  type PreloadedTab,
  type StallScope,
  type TabSnapshot,
} from "./stall-store";

/** `getMultipleAccountsInfo` accepts at most this many addresses. */
const ACCOUNTS_PER_REQUEST = 100;
/** `event` is the first field of a Tab, right after the discriminator. */
const TAB_EVENT_OFFSET = 8;
const NETWORK_TIMEOUT_MS = 15_000;

export function chunk<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
    items.slice(i * size, (i + 1) * size),
  );
}

async function fetchStallClaims(
  connection: Connection,
  scope: StallScope,
  tabs: PublicKey[],
): Promise<bigint[]> {
  const addresses = tabs.map(
    (tab) => voucherAccounts(scope.program, scope.stall, tab)[1],
  );
  const pages = await Promise.all(
    chunk(addresses, ACCOUNTS_PER_REQUEST).map((page) =>
      withTimeout(
        connection.getMultipleAccountsInfo(page),
        NETWORK_TIMEOUT_MS,
      ),
    ),
  );
  // No account yet means this stall has never claimed from that tab.
  return pages
    .flat()
    .map((info) =>
      info?.owner.equals(scope.program) ? decodeStallClaim(info.data) : 0n,
    );
}

async function fetchEventTabs(
  program: TabProgram,
  scope: StallScope,
): Promise<PreloadedTab[]> {
  const { connection } = program.provider;
  const accounts = await withTimeout(
    connection.getProgramAccounts(scope.program, {
      filters: [
        { memcmp: program.coder.accounts.memcmp("tab") },
        {
          memcmp: {
            offset: TAB_EVENT_OFFSET,
            bytes: scope.event.toBase58(),
          },
        },
      ],
    }),
    NETWORK_TIMEOUT_MS,
  );
  const tabs = accounts.map(({ pubkey, account }) =>
    decodeTab(program, pubkey, account.data),
  );
  const claimed = await fetchStallClaims(
    connection,
    scope,
    tabs.map((tab) => tab.address),
  );
  return tabs.map((tab, index) => ({
    tab: tab.address,
    spendKey: tab.spendKey,
    deposited: tab.deposited,
    claimedTotal: tab.claimedTotal,
    stallClaimed: claimed[index],
    refunded: tab.refunded,
  }));
}

const larger = (a: bigint, b: bigint) => (a > b ? a : b);

/**
 * Tabs are never closed and their counters only grow, so a lagging RPC node must
 * not make a tab disappear or a claimed amount shrink.
 */
export function mergeTabs(
  previous: TabSnapshot | null,
  fresh: PreloadedTab[],
): TabSnapshot["tabs"] {
  const tabs = new Map(previous?.tabs);
  for (const tab of fresh) {
    const address = tab.tab.toBase58();
    const old = tabs.get(address);
    tabs.set(
      address,
      old
        ? {
            ...tab,
            deposited: larger(old.deposited, tab.deposited),
            claimedTotal: larger(old.claimedTotal, tab.claimedTotal),
            stallClaimed: larger(old.stallClaimed, tab.stallClaimed),
            refunded: old.refunded || tab.refunded,
          }
        : tab,
    );
  }
  return tabs;
}

export async function updateSnapshot(
  program: TabProgram,
  store: KeyValueStore,
  scope: StallScope,
  now: number = Math.floor(Date.now() / 1000),
): Promise<TabSnapshot> {
  const fresh = await fetchEventTabs(program, scope);
  // Read the previous copy after the download: it may have changed meanwhile.
  const snapshot = {
    fetchedAt: now,
    tabs: mergeTabs(loadSnapshot(store, scope), fresh),
  };
  saveSnapshot(store, scope, snapshot);
  return snapshot;
}

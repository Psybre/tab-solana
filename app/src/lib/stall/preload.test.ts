import { BN } from "@anchor-lang/core";
import idl from "@tab/idl";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createMemoryStore } from "../memory-store";
import { voucherAccounts } from "../program/claim-vouchers";
import { createTabProgram } from "../program/tab-program";
import { chunk, mergeTabs, updateSnapshot } from "./preload";
import {
  loadSnapshot,
  type PreloadedTab,
  type StallScope,
} from "./stall-store";

const programId = new PublicKey(idl.address);
const key = () => Keypair.generate().publicKey;
const scope: StallScope = { program: programId, event: key(), stall: key() };

describe("updateSnapshot", () => {
  it("saves every tab of the event with what this stall already claimed", async () => {
    const connection = new Connection("http://127.0.0.1:1");
    const program = createTabProgram(connection, programId);
    const tabs = [key(), key()];
    const spendKey = key();
    const tabData = await program.coder.accounts.encode("tab", {
      event: scope.event,
      owner: key(),
      spendKey,
      deposited: new BN(50_000_000),
      claimedTotal: new BN(12_000_000),
      refunded: false,
      bump: 1,
    });
    const claim = Buffer.alloc(17);
    claim.writeBigUInt64LE(12_000_000n, 8);
    const claimed = voucherAccounts(programId, scope.stall, tabs[0])[1];
    connection.getProgramAccounts = (async (
      _id: PublicKey,
      config: { filters: unknown[] },
    ) => {
      assert.equal(config.filters.length, 2);
      return tabs.map((pubkey) => ({ pubkey, account: { data: tabData } }));
    }) as unknown as Connection["getProgramAccounts"];
    connection.getMultipleAccountsInfo = (async (addresses: PublicKey[]) =>
      addresses.map((address) =>
        address.equals(claimed) ? { owner: programId, data: claim } : null,
      )) as unknown as Connection["getMultipleAccountsInfo"];
    const store = createMemoryStore();

    await updateSnapshot(program, store, scope, 99);

    const saved = loadSnapshot(store, scope)!;
    assert.equal(saved.fetchedAt, 99);
    assert.equal(saved.tabs.size, 2);
    const first = saved.tabs.get(tabs[0].toBase58())!;
    assert.ok(first.spendKey.equals(spendKey));
    assert.equal(first.stallClaimed, 12_000_000n);
    assert.equal(saved.tabs.get(tabs[1].toBase58())!.stallClaimed, 0n);
  });
});

describe("mergeTabs", () => {
  const tab: PreloadedTab = {
    tab: key(),
    spendKey: key(),
    deposited: 50n,
    claimedTotal: 20n,
    stallClaimed: 20n,
    refunded: false,
  };
  const previous = {
    fetchedAt: 1,
    tabs: new Map([[tab.tab.toBase58(), tab]]),
  };

  it("never lets a lagging node undo claims or drop a tab", () => {
    const stale = { ...tab, claimedTotal: 0n, stallClaimed: 0n };

    assert.deepEqual(
      mergeTabs(previous, [stale]).get(tab.tab.toBase58()),
      tab,
    );
    assert.equal(mergeTabs(previous, []).size, 1);
  });
});

describe("chunk", () => {
  it("splits into groups of at most the given size", () => {
    assert.deepEqual(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
    assert.deepEqual(chunk([], 4), []);
  });
});

import { findTabPda, verifyVoucher } from "@tab/sdk";
import { Keypair } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { CorruptDataError } from "../json-store";
import { createMemoryStore } from "../memory-store";
import { PayloadError, type OrderPayload } from "../qr-payloads";
import {
  getOrCreateSpendKey,
  loadLedger,
  type TabScope,
} from "./attendee-store";
import { availableBalance, signPayment, voucherFor } from "./payments";

const USDC = 1_000_000n;
const tab = { deposited: 50n * USDC, claimedTotal: 0n };

function setUp() {
  const store = createMemoryStore();
  const scope: TabScope = {
    program: Keypair.generate().publicKey,
    event: Keypair.generate().publicKey,
    owner: Keypair.generate().publicKey,
  };
  const spendKey = getOrCreateSpendKey(store, scope);
  const openEvent = {
    tab: { ...tab, spendKey: spendKey.publicKey },
    settleTs: 2_000,
    now: 1_000,
  };
  const order = (amount: bigint, stall = Keypair.generate().publicKey) =>
    ({
      event: scope.event,
      stall,
      stallName: "Tacos Lupita",
      amount,
    }) satisfies OrderPayload;
  return { store, scope, spendKey, order, openEvent };
}

describe("getOrCreateSpendKey", () => {
  it("never replaces a saved key", () => {
    const { store, scope, spendKey } = setUp();

    const again = getOrCreateSpendKey(store, scope);

    assert.ok(again.publicKey.equals(spendKey.publicKey));
  });

  it("refuses to overwrite unreadable data", () => {
    const { scope } = setUp();
    const store = createMemoryStore();
    const corrupted = { ...store, getItem: () => "not json" };

    assert.throws(
      () => getOrCreateSpendKey(corrupted, scope),
      CorruptDataError,
    );
  });
});

describe("signPayment", () => {
  it("signs a voucher the SDK verifies against the tab's spend key", () => {
    const { store, scope, spendKey, order, openEvent } = setUp();

    const voucher = signPayment(store, scope, order(8n * USDC), openEvent);

    const [tabAddress] = findTabPda(scope.program, scope.event, scope.owner);
    assert.ok(voucher.tab.equals(tabAddress));
    assert.ok(
      verifyVoucher(voucher, voucher.signature, spendKey.publicKey),
    );
  });

  it("accumulates per stall and spends from one shared balance", () => {
    const { store, scope, order, openEvent } = setUp();
    const tacos = Keypair.generate().publicKey;

    signPayment(store, scope, order(8n * USDC, tacos), openEvent);
    const second = signPayment(store, scope, order(5n * USDC, tacos), openEvent);
    const other = signPayment(store, scope, order(12n * USDC), openEvent);

    assert.equal(second.cumulativeAmount, 13n * USDC);
    assert.equal(other.cumulativeAmount, 12n * USDC);
    assert.equal(
      availableBalance(tab, loadLedger(store, scope)),
      25n * USDC,
    );
  });

  it("refuses to overspend and leaves the ledger unchanged", () => {
    const { store, scope, order, openEvent } = setUp();
    signPayment(store, scope, order(45n * USDC), openEvent);

    assert.throws(
      () => signPayment(store, scope, order(6n * USDC), openEvent),
      PayloadError,
    );
    assert.equal(loadLedger(store, scope).size, 1);
  });

  it("refuses to sign with a key the tab does not accept", () => {
    const { store, scope, order, openEvent } = setUp();
    const otherKey = { ...openEvent.tab, spendKey: Keypair.generate().publicKey };

    assert.throws(
      () =>
        signPayment(store, scope, order(USDC), { ...openEvent, tab: otherKey }),
      /spend key/,
    );
    assert.equal(loadLedger(store, scope).size, 0);
  });

  it("refuses to sign once the event has settled", () => {
    const { store, scope, order, openEvent } = setUp();
    const closed = { ...openEvent, now: openEvent.settleTs };

    assert.throws(
      () => signPayment(store, scope, order(USDC), closed),
      /closed/,
    );
    assert.equal(loadLedger(store, scope).size, 0);
  });

  it("refuses an order from another event", () => {
    const { store, scope, order, openEvent } = setUp();
    const foreign = { ...order(USDC), event: Keypair.generate().publicKey };

    assert.throws(
      () => signPayment(store, scope, foreign, openEvent),
      /different event/,
    );
  });

  it("returns no voucher when it cannot be saved", () => {
    const { store, scope, order, openEvent } = setUp();
    const readOnly = {
      ...store,
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };

    assert.throws(
      () => signPayment(readOnly, scope, order(USDC), openEvent),
      /quota exceeded/,
    );
  });

  it("can show the same voucher again without charging again", () => {
    const { store, scope, order, openEvent } = setUp();
    const stall = Keypair.generate().publicKey;
    const paid = order(8n * USDC, stall);
    const voucher = signPayment(store, scope, paid, openEvent);

    const saved = loadLedger(store, scope).get(stall.toBase58());

    assert.deepEqual(voucherFor(scope, saved!), voucher);
    assert.equal(
      availableBalance(tab, loadLedger(store, scope)),
      42n * USDC,
    );
  });
});

describe("availableBalance", () => {
  it("trusts the chain when it has claimed more than this phone recorded", () => {
    const claimed = { deposited: 50n * USDC, claimedTotal: 20n * USDC };

    assert.equal(availableBalance(claimed, new Map()), 30n * USDC);
  });
});

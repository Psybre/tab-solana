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
  const order = (amount: bigint, stall = Keypair.generate().publicKey) =>
    ({
      event: scope.event,
      stall,
      stallName: "Tacos Lupita",
      amount,
    }) satisfies OrderPayload;
  return { store, scope, spendKey, order };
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
    const { store, scope, spendKey, order } = setUp();

    const voucher = signPayment(store, scope, tab, order(8n * USDC));

    const [tabAddress] = findTabPda(scope.program, scope.event, scope.owner);
    assert.ok(voucher.tab.equals(tabAddress));
    assert.ok(
      verifyVoucher(voucher, voucher.signature, spendKey.publicKey),
    );
  });

  it("accumulates per stall and spends from one shared balance", () => {
    const { store, scope, order } = setUp();
    const tacos = Keypair.generate().publicKey;

    signPayment(store, scope, tab, order(8n * USDC, tacos));
    const second = signPayment(store, scope, tab, order(5n * USDC, tacos));
    const other = signPayment(store, scope, tab, order(12n * USDC));

    assert.equal(second.cumulativeAmount, 13n * USDC);
    assert.equal(other.cumulativeAmount, 12n * USDC);
    assert.equal(
      availableBalance(tab, loadLedger(store, scope)),
      25n * USDC,
    );
  });

  it("refuses to overspend and leaves the ledger unchanged", () => {
    const { store, scope, order } = setUp();
    signPayment(store, scope, tab, order(45n * USDC));

    assert.throws(
      () => signPayment(store, scope, tab, order(6n * USDC)),
      PayloadError,
    );
    assert.equal(loadLedger(store, scope).size, 1);
  });

  it("refuses an order from another event", () => {
    const { store, scope, order } = setUp();
    const foreign = { ...order(USDC), event: Keypair.generate().publicKey };

    assert.throws(
      () => signPayment(store, scope, tab, foreign),
      /different event/,
    );
  });

  it("returns no voucher when it cannot be saved", () => {
    const { store, scope, order } = setUp();
    const readOnly = {
      ...store,
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };

    assert.throws(
      () => signPayment(readOnly, scope, tab, order(USDC)),
      /quota exceeded/,
    );
  });

  it("can show the same voucher again without charging again", () => {
    const { store, scope, order } = setUp();
    const stall = Keypair.generate().publicKey;
    const voucher = signPayment(store, scope, tab, order(8n * USDC, stall));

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

import { signVoucher } from "@tab/sdk";
import { Keypair, PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createMemoryStore } from "../memory-store";
import { PayloadError, serializeVoucher } from "../qr-payloads";
import {
  loadSnapshot,
  loadVoucherBook,
  saveSnapshot,
  type PreloadedTab,
  type StallScope,
} from "./stall-store";
import { acceptVoucher, pendingVouchers } from "./vouchers";

const USDC = 1_000_000n;
const key = () => Keypair.generate().publicKey;
const usdc = (amount: number) => BigInt(amount) * USDC;

function setUp(tabState: Partial<PreloadedTab> = {}) {
  const store = createMemoryStore();
  const scope: StallScope = { program: key(), event: key(), stall: key() };
  const spendKey = Keypair.generate();
  const tab: PreloadedTab = {
    tab: key(),
    spendKey: spendKey.publicKey,
    deposited: usdc(100),
    claimedTotal: 0n,
    stallClaimed: 0n,
    refunded: false,
    ...tabState,
  };
  saveSnapshot(store, scope, {
    fetchedAt: 1,
    tabs: new Map([[tab.tab.toBase58(), tab]]),
  });

  const voucher = (
    cumulative: number,
    changes: { stall?: PublicKey; event?: PublicKey; tab?: PublicKey } = {},
    signer = spendKey,
  ) => {
    const fields = {
      event: scope.event,
      stall: scope.stall,
      tab: tab.tab,
      cumulativeAmount: usdc(cumulative),
      ...changes,
    };
    return serializeVoucher({
      ...fields,
      signature: signVoucher(fields, signer.secretKey),
    });
  };
  const context = (order: number) => ({
    orderAmount: usdc(order),
    offlineCap: usdc(50),
    settleTs: 2_000,
    now: 1_000,
  });
  const accept = (payload: string, order: number) =>
    acceptVoucher(store, scope, payload, context(order));
  const pending = () =>
    pendingVouchers(
      loadVoucherBook(store, scope),
      loadSnapshot(store, scope),
    );
  return { store, scope, tab, voucher, context, accept, pending };
}

const rejects = (attempt: () => unknown, message: RegExp) =>
  assert.throws(
    attempt,
    (error: Error) =>
      error instanceof PayloadError && message.test(error.message),
    `expected ${message}`,
  );

describe("acceptVoucher", () => {
  it("accepts valid vouchers and keeps only the latest per tab", () => {
    const { voucher, accept, pending } = setUp();

    assert.deepEqual(accept(voucher(12), 12), {
      received: usdc(12),
      includesEarlier: false,
    });
    assert.equal(accept(voucher(20), 8).received, usdc(8));

    const [only, ...others] = pending();
    assert.equal(others.length, 0);
    assert.equal(only.owed, usdc(20));
  });

  it("flags a voucher that also pays one the stall never scanned", () => {
    const { voucher, accept } = setUp();

    assert.deepEqual(accept(voucher(13), 8), {
      received: usdc(13),
      includesEarlier: true,
    });
  });

  it("rejects a repeated or older voucher", () => {
    const { voucher, accept } = setUp();
    accept(voucher(12), 12);

    rejects(() => accept(voucher(12), 12), /already used/);
    rejects(() => accept(voucher(5), 1), /already used/);
  });

  it("rejects what was already claimed on chain, even on a new phone", () => {
    const { voucher, accept } = setUp({
      stallClaimed: usdc(12),
      claimedTotal: usdc(12),
    });

    rejects(() => accept(voucher(12), 12), /already used/);
    assert.equal(accept(voucher(15), 3).received, usdc(3));
  });

  it("rejects a voucher that pays less than the order", () => {
    const { voucher, accept } = setUp();

    rejects(() => accept(voucher(7), 8), /less than the 8 USDC order/);
  });

  it("rejects a bad signature, another stall, event or unknown tab", () => {
    const { voucher, accept, pending } = setUp();

    rejects(
      () => accept(voucher(5, {}, Keypair.generate()), 5),
      /signature/,
    );
    rejects(() => accept(voucher(5, { stall: key() }), 5), /different stall/);
    rejects(() => accept(voucher(5, { event: key() }), 5), /different event/);
    rejects(() => accept(voucher(5, { tab: key() }), 5), /Unknown customer/);
    assert.equal(pending().length, 0);
  });

  it("rejects an amount tampered with after signing", () => {
    const { voucher, accept } = setUp();
    const tampered = JSON.stringify({
      ...JSON.parse(voucher(5)),
      cum: String(usdc(40)),
    });

    rejects(() => accept(tampered, 5), /signature/);
  });

  it("limits unclaimed vouchers to what the tab had left", () => {
    const { voucher, accept } = setUp({
      deposited: usdc(50),
      claimedTotal: usdc(40),
    });

    rejects(() => accept(voucher(11), 11), /had 10 USDC left/);
    assert.equal(accept(voucher(10), 10).received, usdc(10));
  });

  it("applies the offline limit to everything still unclaimed", () => {
    const { voucher, accept } = setUp();
    accept(voucher(45), 45);

    rejects(() => accept(voucher(51), 6), /offline limit/);
    assert.equal(accept(voucher(50), 5).received, usdc(5));
  });

  it("rejects refunded tabs and closed events", () => {
    const refunded = setUp({ refunded: true });
    const closed = setUp();

    rejects(() => refunded.accept(refunded.voucher(5), 5), /refunded/);
    rejects(
      () =>
        acceptVoucher(closed.store, closed.scope, closed.voucher(5), {
          ...closed.context(5),
          now: 2_000,
        }),
      /closed/,
    );
  });

  it("does not report a payment it could not save", () => {
    const { store, scope, voucher, context } = setUp();
    store.setItem = () => {
      throw new Error("quota exceeded");
    };

    assert.throws(
      () => acceptVoucher(store, scope, voucher(5), context(5)),
      /quota exceeded/,
    );
  });
});

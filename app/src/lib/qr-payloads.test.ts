import { Keypair } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  parseOrder,
  parseVoucher,
  PayloadError,
  serializeOrder,
  serializeVoucher,
} from "./qr-payloads";

const event = Keypair.generate().publicKey;
const stall = Keypair.generate().publicKey;

const validOrder = {
  v: 1,
  t: "order",
  event: event.toBase58(),
  stall: stall.toBase58(),
  name: "Tacos Lupita",
  amount: "8000000",
};

describe("parseOrder", () => {
  it("reads a contract order payload", () => {
    const order = parseOrder(JSON.stringify(validOrder));

    assert.ok(order.event.equals(event));
    assert.ok(order.stall.equals(stall));
    assert.equal(order.stallName, "Tacos Lupita");
    assert.equal(order.amount, 8_000_000n);
  });

  it("rejects codes that are not orders", () => {
    for (const raw of ["https://example.com", "null", "7", "{}"]) {
      assert.throws(() => parseOrder(raw), PayloadError, raw);
    }
  });

  it("rejects an order with any invalid field", () => {
    const changes = [
      { v: 2 },
      { t: "voucher" },
      { event: "not-a-key" },
      { stall: 5 },
      { name: "" },
      { name: "x".repeat(33) },
      { amount: "0" },
      { amount: "-1" },
      { amount: "1.5" },
      { amount: 8000000 },
      { amount: "18446744073709551616" },
    ];
    for (const change of changes) {
      const raw = JSON.stringify({ ...validOrder, ...change });
      assert.throws(() => parseOrder(raw), PayloadError, raw);
    }
  });
});

describe("serializeOrder", () => {
  it("writes the contract payload that parseOrder reads back", () => {
    const raw = serializeOrder(parseOrder(JSON.stringify(validOrder)));

    assert.deepEqual(JSON.parse(raw), validOrder);
    assert.deepEqual(Object.keys(JSON.parse(raw)), Object.keys(validOrder));
  });
});

describe("parseVoucher", () => {
  const voucher = {
    event,
    stall,
    tab: Keypair.generate().publicKey,
    cumulativeAmount: 12_000_000n,
    signature: new Uint8Array(64).fill(3),
  };
  const json = () => JSON.parse(serializeVoucher(voucher));

  it("round-trips a voucher", () => {
    const parsed = parseVoucher(serializeVoucher(voucher));

    assert.ok(parsed.tab.equals(voucher.tab));
    assert.equal(parsed.cumulativeAmount, voucher.cumulativeAmount);
    assert.deepEqual([...parsed.signature], [...voucher.signature]);
  });

  it("rejects orders and vouchers with any invalid field", () => {
    const invalid = [
      validOrder,
      { ...json(), tab: "x" },
      { ...json(), cum: "0" },
      { ...json(), cum: 5 },
      { ...json(), sig: "abc" },
      { ...json(), sig: "not base58 !!" },
      { ...json(), v: "1" },
    ];
    for (const payload of invalid) {
      const raw = JSON.stringify(payload);
      assert.throws(() => parseVoucher(raw), PayloadError, raw);
    }
  });
});

describe("serializeVoucher", () => {
  it("writes exactly the contract fields, amounts as strings", () => {
    const tab = Keypair.generate().publicKey;
    const json = JSON.parse(
      serializeVoucher({
        event,
        stall,
        tab,
        cumulativeAmount: 18_446_744_073_709_551_615n,
        signature: new Uint8Array(64).fill(1),
      }),
    );

    assert.deepEqual(Object.keys(json), [
      "v",
      "event",
      "stall",
      "tab",
      "cum",
      "sig",
    ]);
    assert.equal(json.cum, "18446744073709551615");
  });
});

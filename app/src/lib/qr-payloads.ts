/** QR payload formats: frozen contract, AGENTS.md section 4.1. */
import { U64_MAX } from "@tab/sdk";
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

const PAYLOAD_VERSION = 1;
const ORDER_TYPE = "order";
const MAX_STALL_NAME_BYTES = 32;

/** A scanned code that cannot be used. The message is shown to the user. */
export class PayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayloadError";
  }
}

/** Stall to attendee. Every field comes from an untrusted QR code. */
export interface OrderPayload {
  event: PublicKey;
  stall: PublicKey;
  stallName: string;
  amount: bigint;
}

/** Attendee to stall. */
export interface VoucherPayload {
  event: PublicKey;
  stall: PublicKey;
  tab: PublicKey;
  cumulativeAmount: bigint;
  signature: Uint8Array;
}

type JsonObject = Record<string, unknown>;

function parseJsonObject(raw: string): JsonObject {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw new PayloadError("This QR code is not a TAB code.");
  }
  if (typeof value !== "object" || value === null) {
    throw new PayloadError("This QR code is not a TAB code.");
  }
  const payload = value as JsonObject;
  if (payload.v !== PAYLOAD_VERSION) {
    throw new PayloadError("This QR code is not a supported TAB code.");
  }
  return payload;
}

function readString(payload: JsonObject, field: string): string {
  const value = payload[field];
  if (typeof value !== "string" || value === "") {
    throw new PayloadError(`The QR code has no valid "${field}".`);
  }
  return value;
}

function readPublicKey(payload: JsonObject, field: string): PublicKey {
  const text = readString(payload, field);
  try {
    return new PublicKey(text);
  } catch {
    throw new PayloadError(`The QR code has no valid "${field}".`);
  }
}

function readPositiveU64(payload: JsonObject, field: string): bigint {
  const text = readString(payload, field);
  const value = /^[1-9]\d*$/.test(text) ? BigInt(text) : 0n;
  if (value === 0n || value > U64_MAX) {
    throw new PayloadError(`The QR code has no valid "${field}".`);
  }
  return value;
}

export function parseOrder(raw: string): OrderPayload {
  const payload = parseJsonObject(raw);
  if (payload.t !== ORDER_TYPE) {
    throw new PayloadError("This QR code is not a payment order.");
  }

  const stallName = readString(payload, "name");
  if (new TextEncoder().encode(stallName).length > MAX_STALL_NAME_BYTES) {
    throw new PayloadError('The QR code has no valid "name".');
  }

  return {
    event: readPublicKey(payload, "event"),
    stall: readPublicKey(payload, "stall"),
    stallName,
    amount: readPositiveU64(payload, "amount"),
  };
}

export function serializeVoucher(voucher: VoucherPayload): string {
  return JSON.stringify({
    v: PAYLOAD_VERSION,
    event: voucher.event.toBase58(),
    stall: voucher.stall.toBase58(),
    tab: voucher.tab.toBase58(),
    cum: voucher.cumulativeAmount.toString(),
    sig: bs58.encode(voucher.signature),
  });
}

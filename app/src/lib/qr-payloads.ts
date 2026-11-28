/** QR payload formats: frozen contract, AGENTS.md section 4.1. */
import { U64_MAX } from "@tab/sdk";
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

const PAYLOAD_VERSION = 1;
const ORDER_TYPE = "order";
const MAX_STALL_NAME_BYTES = 32;
const SIGNATURE_BYTES = 64;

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

const PHANTOM_BROWSE_HOSTS = new Set(["phantom.com", "phantom.app"]);
const PHANTOM_BROWSE_PATH = "/ul/browse/";

/**
 * The order QR the stall shows: a Phantom "browse" universal link
 * (https://docs.phantom.com/phantom-deeplinks/other-methods/browse) to
 * `/attendee?order=<order JSON>`. Any phone camera or Google Lens opens the
 * attendee page inside Phantom on the pay screen; the in-app scanner reads it
 * too. The order JSON inside is the 4.1 contract payload, unchanged.
 */
export function orderLink(origin: string, order: OrderPayload): string {
  const target = new URL("/attendee", origin);
  target.searchParams.set("order", serializeOrder(order));
  return `https://phantom.com${PHANTOM_BROWSE_PATH}${encodeURIComponent(
    target.toString(),
  )}?ref=${encodeURIComponent(origin)}`;
}

/** Returns the order JSON from an order link, or the text itself if it is not a link. */
function unwrapOrderLink(raw: string): string {
  const text = raw.trim();
  if (!/^https?:\/\//i.test(text)) {
    return text;
  }
  try {
    let url = new URL(text);
    if (
      PHANTOM_BROWSE_HOSTS.has(url.hostname) &&
      url.pathname.startsWith(PHANTOM_BROWSE_PATH)
    ) {
      url = new URL(
        decodeURIComponent(url.pathname.slice(PHANTOM_BROWSE_PATH.length)),
      );
    }
    const order = url.searchParams.get("order");
    if (order) {
      return order;
    }
  } catch {
    // Falls through to the error below.
  }
  throw new PayloadError("This QR code is not a TAB code.");
}

export function parseOrder(raw: string): OrderPayload {
  const payload = parseJsonObject(unwrapOrderLink(raw));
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

export function serializeOrder(order: OrderPayload): string {
  return JSON.stringify({
    v: PAYLOAD_VERSION,
    t: ORDER_TYPE,
    event: order.event.toBase58(),
    stall: order.stall.toBase58(),
    name: order.stallName,
    amount: order.amount.toString(),
  });
}

function readSignature(payload: JsonObject, field: string): Uint8Array {
  const text = readString(payload, field);
  let signature: Uint8Array | undefined;
  try {
    signature = bs58.decode(text);
  } catch {
    signature = undefined;
  }
  if (signature?.length !== SIGNATURE_BYTES) {
    throw new PayloadError(`The QR code has no valid "${field}".`);
  }
  return signature;
}

export function parseVoucher(raw: string): VoucherPayload {
  const payload = parseJsonObject(raw);
  if (payload.t === ORDER_TYPE) {
    throw new PayloadError(
      "This is a payment order. Scan the customer's voucher instead.",
    );
  }
  return {
    event: readPublicKey(payload, "event"),
    stall: readPublicKey(payload, "stall"),
    tab: readPublicKey(payload, "tab"),
    cumulativeAmount: readPositiveU64(payload, "cum"),
    signature: readSignature(payload, "sig"),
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

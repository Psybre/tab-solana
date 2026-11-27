import { PublicKey } from "@solana/web3.js";
import nacl from "tweetnacl";

export const VOUCHER_MAGIC = Buffer.from("TAB1", "ascii");
export const VOUCHER_LENGTH = 108;
export const U64_MAX = (1n << 64n) - 1n;

export interface VoucherFields {
  event: PublicKey;
  stall: PublicKey;
  tab: PublicKey;
  cumulativeAmount: bigint;
}

function assertU64(value: bigint): void {
  if (value < 0n || value > U64_MAX) {
    throw new RangeError("cumulativeAmount must fit in an unsigned 64-bit integer");
  }
}

export function encodeVoucher(fields: VoucherFields): Buffer {
  assertU64(fields.cumulativeAmount);

  const encoded = Buffer.alloc(VOUCHER_LENGTH);
  VOUCHER_MAGIC.copy(encoded, 0);
  fields.event.toBuffer().copy(encoded, 4);
  fields.stall.toBuffer().copy(encoded, 36);
  fields.tab.toBuffer().copy(encoded, 68);
  encoded.writeBigUInt64LE(fields.cumulativeAmount, 100);
  return encoded;
}

export function signVoucher(
  fields: VoucherFields,
  secretKey: Uint8Array,
): Uint8Array {
  if (secretKey.length !== nacl.sign.secretKeyLength) {
    throw new RangeError("secretKey must be a 64-byte Ed25519 secret key");
  }
  return nacl.sign.detached(encodeVoucher(fields), secretKey);
}

export function verifyVoucher(
  fields: VoucherFields,
  signature: Uint8Array,
  spendKey: Uint8Array | PublicKey,
): boolean {
  if (signature.length !== nacl.sign.signatureLength) {
    return false;
  }

  const publicKey =
    spendKey instanceof PublicKey ? spendKey.toBytes() : spendKey;
  if (publicKey.length !== nacl.sign.publicKeyLength) {
    return false;
  }

  return nacl.sign.detached.verify(
    encodeVoucher(fields),
    signature,
    publicKey,
  );
}

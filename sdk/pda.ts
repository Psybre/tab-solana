import { getAssociatedTokenAddressSync } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";

export function encodeU64LE(value: bigint): Buffer {
  if (value < 0n || value > (1n << 64n) - 1n) {
    throw new RangeError("value must fit in an unsigned 64-bit integer");
  }
  const encoded = Buffer.alloc(8);
  encoded.writeBigUInt64LE(value);
  return encoded;
}

export function findEventPda(
  programId: PublicKey,
  organizer: PublicKey,
  eventId: bigint,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("event"), organizer.toBuffer(), encodeU64LE(eventId)],
    programId,
  );
}

export function findStallPda(
  programId: PublicKey,
  event: PublicKey,
  wallet: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("stall"), event.toBuffer(), wallet.toBuffer()],
    programId,
  );
}

export function findTabPda(
  programId: PublicKey,
  event: PublicKey,
  owner: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("tab"), event.toBuffer(), owner.toBuffer()],
    programId,
  );
}

export function findStallClaimPda(
  programId: PublicKey,
  tab: PublicKey,
  stall: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("claim"), tab.toBuffer(), stall.toBuffer()],
    programId,
  );
}

export function findVaultAddress(
  mint: PublicKey,
  event: PublicKey,
): PublicKey {
  return getAssociatedTokenAddressSync(mint, event, true);
}

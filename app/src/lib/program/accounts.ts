/**
 * Typed views of the program accounts. Anchor's untyped decoder stays behind
 * this file: callers get `bigint` amounts and only the fields the app uses.
 */
import type { BN } from "@anchor-lang/core";
import type { PublicKey } from "@solana/web3.js";
import type { TabProgram } from "./tab-program";

export interface EventAccount {
  address: PublicKey;
  organizer: PublicKey;
  mint: PublicKey;
  vault: PublicKey;
  feeBps: number;
  /** Unix seconds. Deposits and claims close; refunds open. */
  settleTs: number;
}

/** From `settle_ts` on, deposits and claims are rejected by the program. */
export function hasSettled(
  settleTs: number,
  nowSeconds: number = Date.now() / 1000,
): boolean {
  return nowSeconds >= settleTs;
}

export interface TabAccount {
  address: PublicKey;
  event: PublicKey;
  owner: PublicKey;
  spendKey: PublicKey;
  deposited: bigint;
  claimedTotal: bigint;
  refunded: boolean;
}

export interface StallAccount {
  address: PublicKey;
  event: PublicKey;
  wallet: PublicKey;
  name: string;
  active: boolean;
}

const toBigInt = (value: BN) => BigInt(value.toString());

export function decodeEvent(
  program: TabProgram,
  address: PublicKey,
  data: Buffer,
): EventAccount {
  const raw = program.coder.accounts.decode("event", data);
  return {
    address,
    organizer: raw.organizer,
    mint: raw.mint,
    vault: raw.vault,
    feeBps: raw.feeBps,
    settleTs: raw.settleTs.toNumber(),
  };
}

export function decodeTab(
  program: TabProgram,
  address: PublicKey,
  data: Buffer,
): TabAccount {
  const raw = program.coder.accounts.decode("tab", data);
  return {
    address,
    event: raw.event,
    owner: raw.owner,
    spendKey: raw.spendKey,
    deposited: toBigInt(raw.deposited),
    claimedTotal: toBigInt(raw.claimedTotal),
    refunded: raw.refunded,
  };
}

/** Discriminator (8), `claimed_cumulative` u64, `bump` u8. */
const STALL_CLAIM_BYTES = 17;

/**
 * `claimed_cumulative` of a `StallClaim`. The account only appears among
 * `claim_vouchers`' remaining accounts, so the IDL cannot decode it.
 */
export function decodeStallClaim(data: Buffer): bigint {
  if (data.length < STALL_CLAIM_BYTES) {
    throw new Error("This is not a StallClaim account.");
  }
  return data.readBigUInt64LE(8);
}

export function decodeStall(
  program: TabProgram,
  address: PublicKey,
  data: Buffer,
): StallAccount {
  const raw = program.coder.accounts.decode("stall", data);
  return {
    address,
    event: raw.event,
    wallet: raw.wallet,
    name: raw.name,
    active: raw.active,
  };
}

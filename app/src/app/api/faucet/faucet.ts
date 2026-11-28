import {
  createAssociatedTokenAccountIdempotentInstruction,
  createMintToCheckedInstruction,
  getAssociatedTokenAddressSync,
  getMint,
} from "@solana/spl-token";
import {
  PublicKey,
  Transaction,
  sendAndConfirmTransaction,
  type Connection,
  type Keypair,
} from "@solana/web3.js";
import { ConfigError, RequestError } from "../_shared/server-config";
import { RateLimiter } from "../_shared/rate-limit";

export const DECIMALS = 6;
const UNIT = 10n ** BigInt(DECIMALS);

export const FAUCET_AMOUNT = 100n * UNIT;
/** A wallet holding this much test USDC or more gets nothing. */
export const FAUCET_MAX_BALANCE = 500n * UNIT;

// One drip per wallet every 10 minutes, and 10 per IP per hour.
export const walletLimiter = new RateLimiter(1, 10 * 60_000);
export const ipLimiter = new RateLimiter(10, 60 * 60_000);

export function parseWallet(raw: unknown): PublicKey {
  if (typeof raw !== "string") throw new RequestError(400, "`wallet` must be a base58 address");
  let key: PublicKey;
  try {
    key = new PublicKey(raw);
  } catch {
    throw new RequestError(400, "`wallet` must be a base58 address");
  }
  // A PDA cannot sign, so it could never spend the tokens.
  if (!PublicKey.isOnCurve(key.toBytes())) throw new RequestError(400, "`wallet` must be a wallet address, not a program address");
  return key;
}

export function checkRateLimits(wallet: PublicKey, ip: string): void {
  const ipWait = ipLimiter.take(ip);
  if (ipWait) throw new RequestError(429, `Too many faucet requests, try again in ${ipWait}s`);
  const walletWait = walletLimiter.take(wallet.toBase58());
  if (walletWait) throw new RequestError(429, `This wallet already got test USDC, try again in ${walletWait}s`);
}

/** Event layout: 8-byte discriminator, organizer (32), event_id (8), then mint (32). */
export async function mintFromEvent(connection: Connection, event: PublicKey): Promise<PublicKey> {
  const info = await connection.getAccountInfo(event);
  if (!info || info.data.length < 80) throw new ConfigError("NEXT_PUBLIC_EVENT does not point to a TAB event");
  return new PublicKey(info.data.subarray(48, 80));
}

export async function tokenBalance(connection: Connection, token: PublicKey): Promise<bigint> {
  const info = await connection.getTokenAccountBalance(token).catch(() => null);
  return info ? BigInt(info.value.amount) : 0n;
}

/** Mints FAUCET_AMOUNT test USDC to `wallet`, creating its token account if needed. */
export async function drip(
  connection: Connection,
  authority: Keypair,
  mint: PublicKey,
  wallet: PublicKey,
): Promise<{ signature: string; amount: bigint; token: PublicKey }> {
  const mintInfo = await getMint(connection, mint);
  if (!mintInfo.mintAuthority?.equals(authority.publicKey)) {
    throw new ConfigError("FAUCET_MINT_AUTHORITY_KEYPAIR is not the mint authority of the test USDC mint");
  }
  if (mintInfo.decimals !== DECIMALS) throw new ConfigError("test USDC mint must have 6 decimals");

  const token = getAssociatedTokenAddressSync(mint, wallet);
  const balance = await tokenBalance(connection, token);
  if (balance >= FAUCET_MAX_BALANCE) {
    throw new RequestError(429, "This wallet already holds enough test USDC");
  }

  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(authority.publicKey, token, wallet, mint),
    createMintToCheckedInstruction(mint, token, authority.publicKey, FAUCET_AMOUNT, DECIMALS),
  );
  const signature = await sendAndConfirmTransaction(connection, tx, [authority], { commitment: "confirmed" });
  return { signature, amount: FAUCET_AMOUNT, token };
}

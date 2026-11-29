import {
  PublicKey,
  Transaction,
  VersionedTransaction,
  type Keypair,
} from "@solana/web3.js";
import type { EventAccount } from "../../../lib/program/accounts";
import { buildOpenTabInstruction } from "../../../lib/program/open-tab";
import type { TabProgram } from "../../../lib/program/tab-program";
import { withSponsoredComputeBudget } from "../../../lib/sponsored-compute-budget";
import { formatUsdc, parseUsdc } from "../../../lib/usdc";
import { RequestError } from "../_shared/server-config";
import {
  validateSponsorTransaction,
  type SponsorPolicy,
} from "../sponsor/validate";

export const DEFAULT_ENTRANCE_AMOUNT = "50";
/** Cap entrance QR deposits to 1,000 test USDC to prevent accidental typos. */
export const MAX_DEPOSIT_BASE_UNITS = 1_000_000_000n;

export const SOLANA_PAY_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Accept-Encoding",
};

export interface ParsedSolanaPayRequest {
  account: PublicKey;
  amount: bigint;
  spendKey: PublicKey;
}

function parsePublicKeyField(raw: unknown, fieldName: string): PublicKey {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new RequestError(400, `\`${fieldName}\` must be a base58 public key`);
  }
  try {
    return new PublicKey(raw.trim());
  } catch {
    throw new RequestError(400, `\`${fieldName}\` is not a valid Solana public key`);
  }
}

export function parseSolanaPayRequest(
  searchParams: URLSearchParams,
  body: Record<string, unknown>,
): ParsedSolanaPayRequest {
  const account = parsePublicKeyField(body.account, "account");
  if (!PublicKey.isOnCurve(account.toBytes())) {
    throw new RequestError(400, "`account` must be a user wallet address");
  }

  const rawAmount = searchParams.get("amount") ?? DEFAULT_ENTRANCE_AMOUNT;
  const amount = parseUsdc(rawAmount);
  if (amount === null) {
    throw new RequestError(400, "`amount` must be a positive USDC number");
  }
  if (amount > MAX_DEPOSIT_BASE_UNITS) {
    throw new RequestError(
      400,
      `\`amount\` cannot exceed ${formatUsdc(MAX_DEPOSIT_BASE_UNITS)} USDC`,
    );
  }

  // The spend key must be one the attendee app generated and stored: the app
  // can only sign vouchers with that local key. A tab opened with any other
  // key (e.g. the wallet itself) can never pay, and one tab per (event, owner)
  // means the wallet would be stuck for the whole event.
  const rawSpendKey = searchParams.get("spendKey");
  if (!rawSpendKey) {
    throw new RequestError(
      400,
      "`spendKey` is required: open the tab from the TAB attendee page",
    );
  }
  const spendKey = parsePublicKeyField(rawSpendKey, "spendKey");
  if (spendKey.equals(account)) {
    throw new RequestError(400, "`spendKey` must not be the wallet address");
  }
  return { account, amount, spendKey };
}

/**
 * Entrance poster link: a Phantom "browse" universal link
 * (https://docs.phantom.com/phantom-deeplinks/other-methods/browse) that opens
 * `/attendee?amount=<amount>` inside Phantom's in-app browser. The attendee page
 * creates the spend key on the phone and deposits through the sponsor, so a
 * phone camera scan is enough and the tab can pay at stalls.
 */
export function buildEntranceUrl(origin: string, amountUsdc: string): string {
  const target = new URL("/attendee", origin);
  target.searchParams.set("amount", amountUsdc);
  return `https://phantom.com/ul/browse/${encodeURIComponent(
    target.toString(),
  )}?ref=${encodeURIComponent(origin)}`;
}

/**
 * Builds a Solana Pay Transaction Request URI (`solana:<encoded-https-url>`).
 * Per the Solana Pay spec, the HTTPS URL inside `solana:` must be percent-encoded.
 */
export function buildSolanaPayUrl(
  origin: string,
  amountUsdc: string,
  spendKey?: string,
): string {
  const url = new URL("/api/solana-pay", origin);
  url.searchParams.set("amount", amountUsdc);
  if (spendKey) {
    url.searchParams.set("spendKey", spendKey);
  }
  return `solana:${encodeURIComponent(url.toString())}`;
}

export interface BuildOpenTabTxInput {
  program: TabProgram;
  event: EventAccount;
  owner: PublicKey;
  spendKey: PublicKey;
  amount: bigint;
  blockhash: string;
  lastValidBlockHeight: number;
  sponsor?: Keypair | null;
}

/**
 * Builds a legacy Solana Transaction for Solana Pay (`open_tab`).
 * When a sponsor keypair is provided, the transaction is validated against
 * T22's sponsor allowlist before being partially signed by the sponsor.
 */
export async function buildSolanaPayOpenTabTx({
  program,
  event,
  owner,
  spendKey,
  amount,
  blockhash,
  lastValidBlockHeight,
  sponsor = null,
}: BuildOpenTabTxInput): Promise<{
  transaction: Transaction;
  versionedForCheck: VersionedTransaction;
  sponsored: boolean;
}> {
  const feePayer = sponsor ? sponsor.publicKey : owner;
  const ix = await buildOpenTabInstruction(program, {
    event,
    owner,
    spendKey,
    amount,
    payer: feePayer,
  });

  const tx = new Transaction({
    feePayer,
    blockhash,
    lastValidBlockHeight,
  }).add(...withSponsoredComputeBudget([ix]));

  const serializedUnsigned = tx.serialize({
    requireAllSignatures: false,
    verifySignatures: false,
  });
  const versionedForCheck = VersionedTransaction.deserialize(serializedUnsigned);

  if (sponsor) {
    const policy: SponsorPolicy = {
      sponsor: sponsor.publicKey,
      programId: program.programId,
      event: event.address,
      mint: event.mint,
    };
    validateSponsorTransaction(versionedForCheck, policy);
    tx.partialSign(sponsor);
  }

  return {
    transaction: tx,
    versionedForCheck,
    sponsored: sponsor !== null,
  };
}

// T22: fee-payer sponsor for attendees with 0 SOL.
//
//   GET  /api/sponsor  -> {"feePayer","event","mint"}
//   POST /api/sponsor  {"transaction":"<base64 serialized tx, fee payer = feePayer>"}
//     - wallet already signed (Phantom: sign first, sponsor last): the sponsor signs, sends,
//       confirms and returns {"signature"}
//     - wallet not signed yet: returns {"transaction":"<base64 with the sponsor signature>"}
//       for the wallet to sign and send
//
// The sponsor (SPONSOR_FEE_PAYER_KEYPAIR) only signs transactions that pass
// validateSponsorTransaction (TAB open_tab/refund for this event, ATA creation for its
// mint, capped compute budget), that simulate without error, and that cost it at most
// MAX_SPONSOR_SPEND lamports.

import { PublicKey, VersionedTransaction } from "@solana/web3.js";
import { mintFromEvent } from "../_shared/event";
import { RateLimiter } from "../_shared/rate-limit";
import {
  clientIp,
  ConfigError,
  envKeypair,
  errorResponse,
  optionalPublicKey,
  readJson,
  RequestError,
  serverConnection,
} from "../_shared/server-config";
import { validateSponsorTransaction, type SponsorPolicy } from "./validate";
import idl from "@tab/idl";

/** Fee + Tab rent (~0.0017 SOL) + one ATA rent (~0.002 SOL), with margin. */
const MAX_SPONSOR_SPEND = 5_000_000;
const MAX_TX_BYTES = 1232;

const ipLimiter = new RateLimiter(30, 60 * 60_000);
const subjectLimiter = new RateLimiter(5, 10 * 60_000);

let policyCache: SponsorPolicy | undefined;
async function policy(): Promise<SponsorPolicy> {
  if (policyCache) return policyCache;
  const sponsor = envKeypair("SPONSOR_FEE_PAYER_KEYPAIR").publicKey;
  const event = optionalPublicKey(process.env.NEXT_PUBLIC_EVENT);
  if (!event) throw new ConfigError("NEXT_PUBLIC_EVENT is not set");
  const programId = optionalPublicKey(process.env.NEXT_PUBLIC_PROGRAM_ID) ?? new PublicKey(idl.address);
  const mint = await mintFromEvent(serverConnection(), event);
  policyCache = { sponsor, event, mint, programId };
  return policyCache;
}

export async function GET(): Promise<Response> {
  try {
    const p = await policy();
    return Response.json({ feePayer: p.sponsor.toBase58(), event: p.event.toBase58(), mint: p.mint.toBase58() });
  } catch (error) {
    return errorResponse(error);
  }
}

function decodeTransaction(raw: unknown): VersionedTransaction {
  if (typeof raw !== "string") throw new RequestError(400, "`transaction` must be a base64 string");
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length === 0 || bytes.length > MAX_TX_BYTES) throw new RequestError(400, "transaction size is invalid");
  try {
    // Handles both legacy and v0 messages.
    return VersionedTransaction.deserialize(bytes);
  } catch {
    throw new RequestError(400, "`transaction` is not a serialized Solana transaction");
  }
}

const isSigned = (sig: Uint8Array) => sig.some((b) => b !== 0);

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const tx = decodeTransaction(body.transaction);
    const p = await policy();
    const checked = validateSponsorTransaction(tx, p);

    const ipWait = ipLimiter.take(clientIp(request));
    if (ipWait) throw new RequestError(429, `Too many sponsor requests, try again in ${ipWait}s`);
    const subjectWait = subjectLimiter.take(checked.subject);
    if (subjectWait) throw new RequestError(429, `Too many sponsor requests for this wallet, try again in ${subjectWait}s`);

    // Simulate before signing: never pay for a transaction that fails, and bound what it costs us.
    const connection = serverConnection();
    const before = await connection.getBalance(p.sponsor, "confirmed");
    const sim = await connection.simulateTransaction(tx, {
      sigVerify: false,
      replaceRecentBlockhash: false,
      commitment: "confirmed",
      accounts: { encoding: "base64", addresses: [p.sponsor.toBase58()] },
    });
    if (sim.value.err) {
      throw new RequestError(422, `Transaction would fail: ${JSON.stringify(sim.value.err)}`);
    }
    const after = sim.value.accounts?.[0]?.lamports;
    if (after == null || before - after > MAX_SPONSOR_SPEND) {
      throw new RequestError(403, "Sponsor refused: transaction costs the sponsor too much");
    }

    tx.sign([envKeypair("SPONSOR_FEE_PAYER_KEYPAIR")]);

    if (!tx.signatures.every(isSigned)) {
      return Response.json({ transaction: Buffer.from(tx.serialize()).toString("base64") });
    }
    const signature = await connection.sendRawTransaction(tx.serialize(), { skipPreflight: true });
    // Poll for up to ~45 s; the client can keep checking the signature after that.
    for (let i = 0; i < 45; i++) {
      const status = (await connection.getSignatureStatuses([signature])).value[0];
      if (status?.err) throw new RequestError(422, `Transaction failed: ${JSON.stringify(status.err)}`);
      if (status?.confirmationStatus === "confirmed" || status?.confirmationStatus === "finalized") {
        return Response.json({ signature, confirmed: true });
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    return Response.json({ signature, confirmed: false });
  } catch (error) {
    return errorResponse(error);
  }
}

// T24: Solana Pay Transaction Request for `open_tab` (entrance QR).
//
//   GET  /api/solana-pay              -> {"label","icon"}
//   POST /api/solana-pay?amount=50    {"account":"<attendee pubkey>"}
//     -> {"transaction":"<base64 legacy tx>","message":"..."}
//
// When SPONSOR_FEE_PAYER_KEYPAIR is configured, the sponsor pays fees & Tab rent
// (after passing T22's validateSponsorTransaction, simulation, and spend cap) and
// partially signs the transaction so Phantom only needs the attendee's signature.

import { getAccount, getAssociatedTokenAddressSync, TokenAccountNotFoundError } from "@solana/spl-token";
import { PublicKey, type Keypair } from "@solana/web3.js";
import idl from "@tab/idl";
import { findTabPda } from "@tab/sdk";
import { Buffer } from "buffer";
import { decodeEvent, hasSettled, type EventAccount } from "../../../lib/program/accounts";
import { createTabProgram } from "../../../lib/program/tab-program";
import { formatUsdc } from "../../../lib/usdc";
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
import {
  buildSolanaPayOpenTabTx,
  parseSolanaPayRequest,
  SOLANA_PAY_CORS_HEADERS,
} from "./solana-pay";

/** Fee + Tab rent (~0.0017 SOL), capped at 0.005 SOL (matches T22). */
const MAX_SPONSOR_SPEND = 5_000_000;

const ipLimiter = new RateLimiter(30, 60 * 60_000);
const walletLimiter = new RateLimiter(5, 10 * 60_000);

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(SOLANA_PAY_CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function optionalSponsorKeypair(): Keypair | null {
  if (!process.env.SPONSOR_FEE_PAYER_KEYPAIR?.trim()) {
    return null;
  }
  return envKeypair("SPONSOR_FEE_PAYER_KEYPAIR");
}

function configuredEventAndProgram(): { eventAddress: PublicKey; programId: PublicKey } {
  const eventAddress = optionalPublicKey(process.env.NEXT_PUBLIC_EVENT);
  if (!eventAddress) {
    throw new ConfigError("NEXT_PUBLIC_EVENT is not set");
  }
  const programId =
    optionalPublicKey(process.env.NEXT_PUBLIC_PROGRAM_ID) ??
    new PublicKey(idl.address);
  return { eventAddress, programId };
}

async function loadEvent(
  eventAddress: PublicKey,
  programId: PublicKey,
): Promise<EventAccount> {
  const connection = serverConnection();
  const program = createTabProgram(connection, programId);
  const info = await connection.getAccountInfo(eventAddress);
  if (!info || !info.owner.equals(programId)) {
    throw new ConfigError("NEXT_PUBLIC_EVENT does not point to a TAB event");
  }
  return decodeEvent(program, eventAddress, Buffer.from(info.data));
}

export async function OPTIONS(): Promise<Response> {
  return new Response(null, { status: 204, headers: SOLANA_PAY_CORS_HEADERS });
}

export async function GET(request: Request): Promise<Response> {
  const origin = new URL(request.url).origin;
  return withCors(
    Response.json({
      label: "TAB Festival Vault",
      icon: `${origin}/favicon.ico`,
    }),
  );
}

export async function POST(request: Request): Promise<Response> {
  try {
    const url = new URL(request.url);
    const body = await readJson(request);
    const parsed = parseSolanaPayRequest(url.searchParams, body);

    const { eventAddress, programId } = configuredEventAndProgram();
    const connection = serverConnection();
    const program = createTabProgram(connection, programId);
    const event = await loadEvent(eventAddress, programId);

    if (hasSettled(event.settleTs)) {
      throw new RequestError(400, "This event has closed: new deposits are no longer accepted.");
    }

    const [tabAddress] = findTabPda(programId, event.address, parsed.account);
    const ownerAta = getAssociatedTokenAddressSync(event.mint, parsed.account);

    const [existingTab, tokenAccountResult, latestBlockhash] = await Promise.all([
      connection.getAccountInfo(tabAddress),
      getAccount(connection, ownerAta).catch((err: unknown) => {
        if (err instanceof TokenAccountNotFoundError) return null;
        throw err;
      }),
      connection.getLatestBlockhash("confirmed"),
    ]);

    if (existingTab) {
      throw new RequestError(409, "You already have an open tab for this event.");
    }

    const balance = tokenAccountResult?.amount ?? 0n;
    if (balance < parsed.amount) {
      throw new RequestError(
        400,
        `Need at least ${formatUsdc(parsed.amount)} test USDC (wallet has ${formatUsdc(balance)}). Use "Get test USDC" in TAB first.`,
      );
    }

    const sponsor = optionalSponsorKeypair();
    if (sponsor) {
      const ipWait = ipLimiter.take(clientIp(request));
      if (ipWait) {
        throw new RequestError(429, `Too many requests, try again in ${ipWait}s`);
      }
      const walletWait = walletLimiter.take(parsed.account.toBase58());
      if (walletWait) {
        throw new RequestError(429, `Too many requests for this wallet, try again in ${walletWait}s`);
      }
    }

    const { transaction, versionedForCheck, sponsored } =
      await buildSolanaPayOpenTabTx({
        program,
        event,
        owner: parsed.account,
        spendKey: parsed.spendKey,
        amount: parsed.amount,
        blockhash: latestBlockhash.blockhash,
        lastValidBlockHeight: latestBlockhash.lastValidBlockHeight,
        sponsor,
      });

    if (sponsored && sponsor) {
      const before = await connection.getBalance(sponsor.publicKey, "confirmed");
      const sim = await connection.simulateTransaction(versionedForCheck, {
        sigVerify: false,
        replaceRecentBlockhash: false,
        commitment: "confirmed",
        accounts: {
          encoding: "base64",
          addresses: [sponsor.publicKey.toBase58()],
        },
      });
      if (sim.value.err) {
        throw new RequestError(
          422,
          `Transaction would fail: ${JSON.stringify(sim.value.err)}`,
        );
      }
      const after = sim.value.accounts?.[0]?.lamports;
      if (after == null || before - after > MAX_SPONSOR_SPEND) {
        throw new RequestError(
          403,
          "Sponsor refused: transaction costs the sponsor too much",
        );
      }
    }

    const encoded = transaction
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64");

    const gasNote = sponsored ? " (0 SOL gas sponsored)" : "";
    const message = `Deposit ${formatUsdc(parsed.amount)} USDC into TAB festival vault${gasNote}`;

    return withCors(Response.json({ transaction: encoded, message }));
  } catch (error) {
    return withCors(errorResponse(error));
  }
}

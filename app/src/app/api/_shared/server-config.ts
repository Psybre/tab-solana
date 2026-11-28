import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

// Server-only helpers for the API routes. Secrets come from env vars and are never logged or returned.

export const SERVER_RPC_URL =
  process.env.RPC_URL || process.env.NEXT_PUBLIC_RPC_URL || "https://api.devnet.solana.com";

let connection: Connection | undefined;
export function serverConnection(): Connection {
  connection ??= new Connection(SERVER_RPC_URL, "confirmed");
  return connection;
}

/**
 * Parses a keypair stored in an env var: either the JSON array written by
 * `solana-keygen` / scripts/setup-devnet.ts, or a base58 secret key (Phantom export).
 * Errors never include the value.
 */
export function parseSecretKey(raw: string | undefined, name: string): Keypair {
  const value = raw?.trim();
  if (!value) throw new ConfigError(`${name} is not set`);
  let bytes: Uint8Array;
  try {
    bytes = value.startsWith("[") ? Uint8Array.from(JSON.parse(value)) : bs58.decode(value);
  } catch {
    throw new ConfigError(`${name} is not a JSON byte array or base58 secret key`);
  }
  if (bytes.length !== 64) throw new ConfigError(`${name} must be a 64-byte secret key`);
  try {
    return Keypair.fromSecretKey(bytes);
  } catch {
    throw new ConfigError(`${name} is not a valid ed25519 secret key`);
  }
}

const keypairs = new Map<string, Keypair>();
export function envKeypair(name: string): Keypair {
  let kp = keypairs.get(name);
  if (!kp) {
    kp = parseSecretKey(process.env[name], name);
    keypairs.set(name, kp);
  }
  return kp;
}

export function optionalPublicKey(raw: string | undefined): PublicKey | null {
  if (!raw) return null;
  try {
    return new PublicKey(raw);
  } catch {
    return null;
  }
}

/** Misconfigured server: reported as 503 with the message, which never contains secret values. */
export class ConfigError extends Error {}

/** A request the route refuses: reported with its status and message. */
export class RequestError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function errorResponse(error: unknown): Response {
  if (error instanceof RequestError) {
    return Response.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof ConfigError) {
    console.error(`[api] config: ${error.message}`);
    return Response.json({ error: "Server is not configured" }, { status: 503 });
  }
  // Only the message: never dump objects that could hold a key.
  console.error(`[api] ${error instanceof Error ? error.message : "unknown error"}`);
  return Response.json({ error: "Request failed, try again" }, { status: 502 });
}

/** Best-effort client IP behind Vercel / a proxy. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]!.trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    if (body && typeof body === "object" && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // fall through
  }
  throw new RequestError(400, "Body must be a JSON object");
}

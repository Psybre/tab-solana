// T21: test-USDC faucet (devnet only).
//
//   POST /api/faucet  {"wallet":"<base58>"}
//   200 {"signature":"<devnet tx>","amount":"100000000","token":"<ata>"}
//
// Mint authority: FAUCET_MINT_AUTHORITY_KEYPAIR (server-only). Mint: NEXT_PUBLIC_MINT,
// or the mint of NEXT_PUBLIC_EVENT. Limits: 1 drip per wallet per 10 min, 10 per IP per
// hour (per server instance), and nothing for a wallet that already holds 500 test USDC.

import {
  clientIp,
  ConfigError,
  envKeypair,
  errorResponse,
  optionalPublicKey,
  readJson,
  serverConnection,
} from "../_shared/server-config";
import { mintFromEvent } from "../_shared/event";
import { checkRateLimits, drip, parseWallet } from "./faucet";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await readJson(request);
    const wallet = parseWallet(body.wallet);
    const authority = envKeypair("FAUCET_MINT_AUTHORITY_KEYPAIR");
    const connection = serverConnection();

    let mint = optionalPublicKey(process.env.NEXT_PUBLIC_MINT);
    if (!mint) {
      const event = optionalPublicKey(process.env.NEXT_PUBLIC_EVENT);
      if (!event) throw new ConfigError("set NEXT_PUBLIC_MINT or NEXT_PUBLIC_EVENT");
      mint = await mintFromEvent(connection, event);
    }

    checkRateLimits(wallet, clientIp(request));
    const { signature, amount, token } = await drip(connection, authority, mint, wallet);
    return Response.json({ signature, amount: amount.toString(), token: token.toBase58() });
  } catch (error) {
    return errorResponse(error);
  }
}

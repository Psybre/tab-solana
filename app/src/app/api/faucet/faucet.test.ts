import { Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { RequestError } from "../_shared/server-config";
import { checkRateLimits, parseWallet } from "./faucet";

describe("parseWallet", () => {
  it("accepts a wallet address", () => {
    const k = Keypair.generate().publicKey;
    expect(parseWallet(k.toBase58()).equals(k)).toBe(true);
  });

  it("rejects non-strings, garbage and program addresses", () => {
    expect(() => parseWallet(123)).toThrow(RequestError);
    expect(() => parseWallet("not base58 !!")).toThrow(RequestError);
    const [pda] = PublicKey.findProgramAddressSync([Buffer.from("x")], Keypair.generate().publicKey);
    expect(() => parseWallet(pda.toBase58())).toThrow(/program address/);
  });
});

describe("checkRateLimits", () => {
  it("lets a wallet drip once, then refuses it with 429", () => {
    const w = Keypair.generate().publicKey;
    checkRateLimits(w, "9.9.9.1");
    try {
      checkRateLimits(w, "9.9.9.2");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(RequestError);
      expect((e as RequestError).status).toBe(429);
    }
  });

  it("caps requests per IP across different wallets", () => {
    const ip = "9.9.9.9";
    for (let i = 0; i < 10; i++) checkRateLimits(Keypair.generate().publicKey, ip);
    expect(() => checkRateLimits(Keypair.generate().publicKey, ip)).toThrow(/Too many/);
  });
});

import { Keypair } from "@solana/web3.js";
import bs58 from "bs58";
import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";
import { ConfigError, clientIp, errorResponse, parseSecretKey, RequestError } from "./server-config";

describe("parseSecretKey", () => {
  const kp = Keypair.generate();

  it("reads a solana-keygen JSON array", () => {
    expect(parseSecretKey(JSON.stringify(Array.from(kp.secretKey)), "K").publicKey.equals(kp.publicKey)).toBe(true);
  });

  it("reads a base58 secret key", () => {
    expect(parseSecretKey(bs58.encode(kp.secretKey), "K").publicKey.equals(kp.publicKey)).toBe(true);
  });

  it("rejects missing, malformed and short values without echoing them", () => {
    expect(() => parseSecretKey(undefined, "K")).toThrow(ConfigError);
    expect(() => parseSecretKey("[1,2,3]", "K")).toThrow(/64-byte/);
    const secret = "not-a-key-0OIl";
    try {
      parseSecretKey(secret, "K");
    } catch (e) {
      expect(String(e)).not.toContain(secret);
    }
  });
});

describe("RateLimiter", () => {
  it("allows `limit` hits per window, then reports the wait", () => {
    let t = 0;
    const rl = new RateLimiter(2, 10_000, () => t);
    expect(rl.take("a")).toBe(0);
    expect(rl.take("a")).toBe(0);
    expect(rl.take("a")).toBe(10);
    expect(rl.take("b")).toBe(0);
    t = 10_000;
    expect(rl.take("a")).toBe(0);
  });
});

describe("errorResponse", () => {
  it("maps request errors to their status and hides config details", async () => {
    const r1 = errorResponse(new RequestError(429, "slow down"));
    expect(r1.status).toBe(429);
    expect(await r1.json()).toEqual({ error: "slow down" });
    const r2 = errorResponse(new ConfigError("SECRET_VAR is broken"));
    expect(r2.status).toBe(503);
    expect(JSON.stringify(await r2.json())).not.toContain("SECRET_VAR");
  });
});

describe("clientIp", () => {
  it("takes the first x-forwarded-for entry", () => {
    expect(clientIp(new Request("http://x", { headers: { "x-forwarded-for": "1.2.3.4, 10.0.0.1" } }))).toBe("1.2.3.4");
  });
});

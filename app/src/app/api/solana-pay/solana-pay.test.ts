import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { PROGRAM_ID } from "../../../lib/config";
import type { EventAccount } from "../../../lib/program/accounts";
import { createTabProgram } from "../../../lib/program/tab-program";
import { RequestError } from "../_shared/server-config";
import {
  buildEntranceUrl,
  buildSolanaPayOpenTabTx,
  buildSolanaPayUrl,
  parseSolanaPayRequest,
} from "./solana-pay";

const DUMMY_BLOCKHASH = "11111111111111111111111111111111";

function makeEvent(): EventAccount {
  return {
    address: Keypair.generate().publicKey,
    organizer: Keypair.generate().publicKey,
    mint: Keypair.generate().publicKey,
    vault: Keypair.generate().publicKey,
    feeBps: 500,
    settleTs: Math.floor(Date.now() / 1000) + 3600,
  };
}

describe("parseSolanaPayRequest", () => {
  it("parses default amount with an explicit spendKey", () => {
    const owner = Keypair.generate().publicKey;
    const spendKey = Keypair.generate().publicKey;
    const parsed = parseSolanaPayRequest(
      new URLSearchParams({ spendKey: spendKey.toBase58() }),
      { account: owner.toBase58() },
    );
    expect(parsed.account.equals(owner)).toBe(true);
    expect(parsed.amount).toBe(50_000_000n);
    expect(parsed.spendKey.equals(spendKey)).toBe(true);
  });

  it("refuses a missing spendKey or the wallet as spendKey (the tab could never pay)", () => {
    const owner = Keypair.generate().publicKey.toBase58();
    expect(() =>
      parseSolanaPayRequest(new URLSearchParams(), { account: owner }),
    ).toThrow(RequestError);
    expect(() =>
      parseSolanaPayRequest(new URLSearchParams({ spendKey: owner }), {
        account: owner,
      }),
    ).toThrow(RequestError);
  });

  it("parses custom amount and explicit spendKey", () => {
    const owner = Keypair.generate().publicKey;
    const spendKey = Keypair.generate().publicKey;
    const params = new URLSearchParams({
      amount: "25.5",
      spendKey: spendKey.toBase58(),
    });
    const parsed = parseSolanaPayRequest(params, {
      account: owner.toBase58(),
    });
    expect(parsed.amount).toBe(25_500_000n);
    expect(parsed.spendKey.equals(spendKey)).toBe(true);
  });

  it("rejects invalid account, off-curve PDA, zero amount and oversized amount", () => {
    const spendKey = Keypair.generate().publicKey.toBase58();
    expect(() =>
      parseSolanaPayRequest(new URLSearchParams({ spendKey }), {
        account: "not-a-key",
      }),
    ).toThrow(RequestError);

    const [pda] = PublicKey.findProgramAddressSync([Buffer.from("tab")], PROGRAM_ID);
    expect(() =>
      parseSolanaPayRequest(new URLSearchParams({ spendKey }), {
        account: pda.toBase58(),
      }),
    ).toThrow(RequestError);

    const owner = Keypair.generate().publicKey.toBase58();
    expect(() =>
      parseSolanaPayRequest(new URLSearchParams({ amount: "0", spendKey }), {
        account: owner,
      }),
    ).toThrow(RequestError);

    expect(() =>
      parseSolanaPayRequest(new URLSearchParams({ amount: "5000", spendKey }), {
        account: owner,
      }),
    ).toThrow(RequestError);
  });
});

describe("buildEntranceUrl", () => {
  it("opens /attendee?amount=… inside Phantom's in-app browser", () => {
    expect(buildEntranceUrl("https://tab-solana.vercel.app", "50")).toBe(
      "https://phantom.com/ul/browse/https%3A%2F%2Ftab-solana.vercel.app%2Fattendee%3Famount%3D50?ref=https%3A%2F%2Ftab-solana.vercel.app",
    );
  });
});

describe("buildSolanaPayUrl", () => {
  it("percent-encodes the transaction request URL under the solana: scheme", () => {
    const uri = buildSolanaPayUrl("https://tab-solana.vercel.app", "50");
    expect(uri).toBe(
      "solana:https%3A%2F%2Ftab-solana.vercel.app%2Fapi%2Fsolana-pay%3Famount%3D50",
    );
  });
});

describe("buildSolanaPayOpenTabTx", () => {
  it("builds a sponsored open_tab tx that passes T22 sponsor validation and is partially signed", async () => {
    const program = createTabProgram(
      new Connection("https://api.devnet.solana.com"),
      PROGRAM_ID,
    );
    const event = makeEvent();
    const owner = Keypair.generate().publicKey;
    const spendKey = Keypair.generate().publicKey;
    const sponsor = Keypair.generate();

    const { transaction, sponsored } = await buildSolanaPayOpenTabTx({
      program,
      event,
      owner,
      spendKey,
      amount: 50_000_000n,
      blockhash: DUMMY_BLOCKHASH,
      lastValidBlockHeight: 100,
      sponsor,
    });

    expect(sponsored).toBe(true);
    expect(transaction.feePayer?.equals(sponsor.publicKey)).toBe(true);
    // Sponsor signed; owner signature is still null waiting for Phantom.
    const sponsorSig = transaction.signatures.find((s) =>
      s.publicKey.equals(sponsor.publicKey),
    );
    const ownerSig = transaction.signatures.find((s) =>
      s.publicKey.equals(owner),
    );
    expect(sponsorSig?.signature).not.toBeNull();
    expect(ownerSig?.signature).toBeNull();

    // Must serialize cleanly with requireAllSignatures: false for Solana Pay.
    const base64 = transaction
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64");
    expect(base64.length).toBeGreaterThan(50);
  });

  it("refuses when sponsor equals tab owner", async () => {
    const program = createTabProgram(
      new Connection("https://api.devnet.solana.com"),
      PROGRAM_ID,
    );
    const event = makeEvent();
    const sponsor = Keypair.generate();

    await expect(
      buildSolanaPayOpenTabTx({
        program,
        event,
        owner: sponsor.publicKey,
        spendKey: sponsor.publicKey,
        amount: 50_000_000n,
        blockhash: DUMMY_BLOCKHASH,
        lastValidBlockHeight: 100,
        sponsor,
      }),
    ).rejects.toThrow(RequestError);
  });
});

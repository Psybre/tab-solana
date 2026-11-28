import {
  Keypair,
  SystemProgram,
  Transaction,
  TransactionInstruction,
  type Connection,
} from "@solana/web3.js";
import { describe, expect, it, vi } from "vitest";
import { fetchSponsorFeePayer, requestTestUsdc, sendSponsored } from "./sponsor";

const sponsor = Keypair.generate().publicKey;
const owner = Keypair.generate();
const blockhash = Keypair.generate().publicKey.toBase58();

const connection = {
  getLatestBlockhash: async () => ({ blockhash, lastValidBlockHeight: 100 }),
  getBlockHeight: async () => 50,
  getSignatureStatuses: async () => ({ context: { slot: 1 }, value: [{ confirmationStatus: "confirmed", err: null }] }),
} as unknown as Connection;

const ix = new TransactionInstruction({
  programId: SystemProgram.programId,
  keys: [{ pubkey: owner.publicKey, isSigner: true, isWritable: false }],
  data: Buffer.alloc(0),
});

describe("fetchSponsorFeePayer", () => {
  it("returns the fee payer, or null when the sponsor is not configured", async () => {
    const ok = vi.fn(async () => Response.json({ feePayer: sponsor.toBase58() }));
    expect((await fetchSponsorFeePayer(ok as unknown as typeof fetch))?.equals(sponsor)).toBe(true);
    const down = vi.fn(async () => Response.json({ error: "x" }, { status: 503 }));
    expect(await fetchSponsorFeePayer(down as unknown as typeof fetch)).toBeNull();
  });
});

describe("sendSponsored", () => {
  it("has the wallet sign first with the sponsor as fee payer, then posts it", async () => {
    const signTransaction = vi.fn(async <T,>(tx: T) => {
      (tx as Transaction).partialSign(owner);
      return tx;
    });
    let posted: Transaction | undefined;
    const fakeFetch = vi.fn(async (_url: string, init?: RequestInit) => {
      const { transaction } = JSON.parse(String(init!.body));
      posted = Transaction.from(Buffer.from(transaction, "base64"));
      return Response.json({ signature: "sig123", confirmed: true });
    });

    const sig = await sendSponsored(connection, signTransaction as never, sponsor, [ix], fakeFetch as unknown as typeof fetch);
    expect(sig).toBe("sig123");
    expect(fakeFetch).toHaveBeenCalledWith("/api/sponsor", expect.objectContaining({ method: "POST" }));
    expect(posted!.feePayer!.equals(sponsor)).toBe(true);
    const ownerSig = posted!.signatures.find((s) => s.publicKey.equals(owner.publicKey));
    expect(ownerSig?.signature).not.toBeNull();
  });

  it("shows the sponsor's refusal to the person", async () => {
    const signTransaction = vi.fn(async <T,>(tx: T) => tx);
    const refuse = vi.fn(async () => Response.json({ error: "Sponsor refused: nope" }, { status: 403 }));
    await expect(sendSponsored(connection, signTransaction as never, sponsor, [ix], refuse as unknown as typeof fetch)).rejects.toThrow(
      "Sponsor refused: nope",
    );
  });
});

describe("requestTestUsdc", () => {
  it("posts the wallet and returns the minted amount", async () => {
    const f = vi.fn(async () => Response.json({ signature: "s", amount: "100000000", token: "t" }));
    const r = await requestTestUsdc(owner.publicKey, f as unknown as typeof fetch);
    expect(r.amount).toBe(100_000_000n);
    expect(JSON.parse(String((f.mock.calls[0] as unknown[])[1] && (f.mock.calls[0] as unknown as [string, RequestInit])[1].body))).toEqual({
      wallet: owner.publicKey.toBase58(),
    });
  });
});

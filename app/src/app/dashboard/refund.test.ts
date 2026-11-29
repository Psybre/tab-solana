import { Connection, Keypair, Transaction, VersionedTransaction } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { PROGRAM_ID } from "../../lib/config";
import { createTabProgram } from "../../lib/program/tab-program";
import { validateSponsorTransaction } from "../api/sponsor/validate";
import { withSponsoredComputeBudget } from "../../lib/sponsored-compute-budget";
import { buildRefundInstruction, formatCountdown } from "./refund";

describe("formatCountdown", () => {
  it("formats days, hours, minutes and seconds cleanly", () => {
    expect(formatCountdown(0)).toBe("00m 00s");
    expect(formatCountdown(-10)).toBe("00m 00s");
    expect(formatCountdown(95)).toBe("01m 35s");
    expect(formatCountdown(3_665)).toBe("1h 01m 05s");
    expect(formatCountdown(90_060)).toBe("1d 01h 01m");
  });
});

describe("buildRefundInstruction", () => {
  it("produces a refund transaction accepted by T22 sponsor validation", async () => {
    const program = createTabProgram(
      new Connection("https://api.devnet.solana.com"),
      PROGRAM_ID,
    );
    const sponsor = Keypair.generate().publicKey;
    const event = Keypair.generate().publicKey;
    const mint = Keypair.generate().publicKey;
    const vault = Keypair.generate().publicKey;
    const tab = Keypair.generate().publicKey;
    const owner = Keypair.generate().publicKey;

    const ix = await buildRefundInstruction(program, sponsor, {
      event,
      mint,
      vault,
      tab,
      owner,
    });
    const tx = new Transaction({
      feePayer: sponsor,
      blockhash: "11111111111111111111111111111111",
      lastValidBlockHeight: 100,
    }).add(...withSponsoredComputeBudget([ix]));

    const versioned = VersionedTransaction.deserialize(
      tx.serialize({ requireAllSignatures: false, verifySignatures: false }),
    );
    const validated = validateSponsorTransaction(versioned, {
      sponsor,
      programId: PROGRAM_ID,
      event,
      mint,
    });

    expect(validated.kind).toBe("refund");
    expect(validated.subject).toBe(tab.toBase58());
  });
});

import { Connection, Keypair } from "@solana/web3.js";
import idl from "@tab/idl";
import { encodeU64LE } from "@tab/sdk";
import { Buffer } from "buffer";
import { describe, expect, it } from "vitest";
import { PROGRAM_ID } from "../../lib/config";
import { createTabProgram } from "../../lib/program/tab-program";
import { extractShortfallsFromLogs } from "./fetch-dashboard";

describe("extractShortfallsFromLogs", () => {
  it("extracts Shortfall events with tab, stall and missing amount", () => {
    const program = createTabProgram(
      new Connection("https://api.devnet.solana.com"),
      PROGRAM_ID,
    );
    const tab = Keypair.generate().publicKey;
    const stall = Keypair.generate().publicKey;
    const shortfallEvent = idl.events.find((e) => e.name === "Shortfall");
    if (!shortfallEvent) {
      throw new Error("Shortfall event missing from IDL");
    }
    const encoded = Buffer.concat([
      Buffer.from(shortfallEvent.discriminator),
      tab.toBuffer(),
      stall.toBuffer(),
      encodeU64LE(20_000_000n),
    ]).toString("base64");
    const logs = [
      `Program ${PROGRAM_ID.toBase58()} invoke [1]`,
      `Program data: ${encoded}`,
      `Program ${PROGRAM_ID.toBase58()} success`,
    ];

    const records = extractShortfallsFromLogs(program, logs, "sig-abc", 1700000);
    expect(records).toEqual([
      {
        tab: tab.toBase58(),
        stall: stall.toBase58(),
        missing: 20_000_000n,
        signature: "sig-abc",
        blockTime: 1700000,
      },
    ]);
  });

  it("returns an empty list when no Shortfall events are in the logs", () => {
    const program = createTabProgram(
      new Connection("https://api.devnet.solana.com"),
      PROGRAM_ID,
    );
    const records = extractShortfallsFromLogs(
      program,
      [`Program ${PROGRAM_ID.toBase58()} invoke [1]`, "Program log: ok"],
      "sig-empty",
      null,
    );
    expect(records).toEqual([]);
  });
});

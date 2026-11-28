import { Program, type Idl } from "@anchor-lang/core";
import type { Connection, PublicKey } from "@solana/web3.js";
import idl from "@tab/idl";

/** Anchor client for building instructions and decoding accounts. */
export function createTabProgram(connection: Connection, programId: PublicKey) {
  return new Program(
    { ...(idl as Idl), address: programId.toBase58() },
    { connection },
  );
}

export type TabProgram = ReturnType<typeof createTabProgram>;

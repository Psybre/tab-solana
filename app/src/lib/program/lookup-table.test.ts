import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import type { SendTransaction } from "../send-instructions";
import { prepareLookupTable } from "./lookup-table";

const key = () => Keypair.generate().publicKey;

describe("prepareLookupTable", () => {
  it("remembers a new table as soon as its creation is sent", async () => {
    const connection = new Connection("http://127.0.0.1:1");
    const created: PublicKey[] = [];
    Object.assign(connection, {
      getSlot: async () => 100,
      getLatestBlockhash: async () => ({
        blockhash: key().toBase58(),
        lastValidBlockHeight: 1,
      }),
      // The cluster never confirms: the blockhash simply expires.
      getBlockHeight: async () => 2,
      getSignatureStatuses: async () => ({
        context: { slot: 1 },
        value: [null],
      }),
    });

    await assert.rejects(
      prepareLookupTable({
        connection,
        sendTransaction: (async () => "signature") as SendTransaction,
        authority: key(),
        savedAddress: null,
        addresses: [key()],
        onCreated: (address) => created.push(address),
      }),
    );

    assert.equal(created.length, 1);
  });
});

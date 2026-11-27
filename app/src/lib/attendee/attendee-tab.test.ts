import { BN } from "@anchor-lang/core";
import idl from "@tab/idl";
import {
  Connection,
  Keypair,
  PublicKey,
  type AccountInfo,
} from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createMemoryStore } from "../memory-store";
import type { AccountReader } from "../program/account-reader";
import { createTabProgram } from "../program/tab-program";
import { PayloadError, type OrderPayload } from "../qr-payloads";
import { resolveOrderStall } from "./attendee-tab";

const programId = new PublicKey(idl.address);
const program = createTabProgram(
  new Connection("http://127.0.0.1:1"),
  programId,
);
const key = () => Keypair.generate().publicKey;

const order: OrderPayload = {
  event: key(),
  stall: key(),
  stallName: "Name typed into the QR",
  amount: 1_000_000n,
};

function setUp(data: Buffer | null) {
  const network = { data, offline: false };
  const reader: AccountReader = {
    store: createMemoryStore(),
    programId,
    isOffline: () => network.offline,
    connection: {
      getAccountInfo: async () =>
        network.data &&
        ({ owner: programId, data: network.data } as AccountInfo<Buffer>),
    },
  };
  return { network, reader };
}

const stallData = (active = true) =>
  program.coder.accounts.encode("stall", {
    event: order.event,
    wallet: key(),
    name: "Tacos Lupita",
    active,
    bump: 1,
  });

describe("resolveOrderStall", () => {
  it("replaces the QR name with the registered one", async () => {
    const { reader } = setUp(await stallData());

    const resolved = await resolveOrderStall(program, reader, order);

    assert.equal(resolved.order.stallName, "Tacos Lupita");
    assert.equal(resolved.verified, true);
  });

  it("rejects missing, inactive and non-stall accounts with a QR error", async () => {
    const eventData = await program.coder.accounts.encode("event", {
      organizer: key(),
      eventId: new BN(1),
      mint: key(),
      vault: key(),
      feeBps: 500,
      endTs: new BN(1),
      settleTs: new BN(2),
      bump: 1,
    });

    for (const data of [null, await stallData(false), eventData]) {
      await assert.rejects(
        resolveOrderStall(program, setUp(data).reader, order),
        PayloadError,
      );
    }
  });

  it("does not block an offline payment because of an old 'not found'", async () => {
    const { network, reader } = setUp(null);
    await assert.rejects(resolveOrderStall(program, reader, order));

    network.offline = true;
    const resolved = await resolveOrderStall(program, reader, order);

    assert.equal(resolved.verified, false);
    assert.equal(resolved.order.stallName, order.stallName);
  });
});

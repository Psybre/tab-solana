/** Checks the app's Anchor usage against the committed IDL, without a network. */
import { BN } from "@anchor-lang/core";
import { findTabPda } from "@tab/sdk";
import idl from "@tab/idl";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { decodeEvent, decodeTab, type EventAccount } from "./accounts";
import { buildOpenTabInstruction } from "./open-tab";
import { createTabProgram } from "./tab-program";

const program = createTabProgram(
  new Connection("http://127.0.0.1:1"),
  new PublicKey(idl.address),
);
const key = () => Keypair.generate().publicKey;

describe("account decoding", () => {
  it("returns bigint amounts that keep full u64 precision", async () => {
    const fields = { event: key(), owner: key(), spendKey: key() };
    const data = await program.coder.accounts.encode("tab", {
      ...fields,
      deposited: new BN("18446744073709551615"),
      claimedTotal: new BN(20_000_000),
      refunded: false,
      bump: 254,
    });

    const tab = decodeTab(program, key(), data);

    assert.ok(tab.spendKey.equals(fields.spendKey));
    assert.equal(tab.deposited, 18_446_744_073_709_551_615n);
    assert.equal(tab.claimedTotal, 20_000_000n);
  });

  it("reads the event's fee and settlement time", async () => {
    const data = await program.coder.accounts.encode("event", {
      organizer: key(),
      eventId: new BN(7),
      mint: key(),
      vault: key(),
      feeBps: 500,
      endTs: new BN(1_800_000_000),
      settleTs: new BN(1_800_600_000),
      bump: 255,
    });

    const event = decodeEvent(program, key(), data);

    assert.equal(event.feeBps, 500);
    assert.equal(event.settleTs, 1_800_600_000);
  });
});

describe("buildOpenTabInstruction", () => {
  it("lets the attendee pay and sign, and targets the tab PDA", async () => {
    const owner = key();
    const event: EventAccount = {
      address: key(),
      organizer: key(),
      mint: key(),
      vault: key(),
      feeBps: 500,
      settleTs: 1_800_600_000,
    };

    const instruction = await buildOpenTabInstruction(program, {
      event,
      owner,
      spendKey: key(),
      amount: 50_000_000n,
    });

    const names = idl.instructions.find((i) => i.name === "open_tab")!.accounts;
    const byName = new Map(
      instruction.keys.map((meta, i) => [names[i].name, meta]),
    );
    const [tab] = findTabPda(program.programId, event.address, owner);
    assert.ok(byName.get("tab")!.pubkey.equals(tab));
    assert.ok(byName.get("payer")!.pubkey.equals(owner));
    assert.deepEqual(
      instruction.keys.filter((meta) => meta.isSigner).map((m) => m.pubkey),
      [owner, owner],
    );
    assert.ok(instruction.programId.equals(program.programId));
  });
});

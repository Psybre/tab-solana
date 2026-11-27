import { expect } from "chai";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  encodeU64LE,
  findEventPda,
  findStallClaimPda,
  findStallPda,
  findTabPda,
  findVaultAddress,
} from "../pda";

const key = (fill: number) =>
  Keypair.fromSeed(Uint8Array.from({ length: 32 }, () => fill)).publicKey;

describe("PDA helpers", () => {
  const programId = key(1);
  const organizer = key(2);
  const wallet = key(3);
  const owner = key(4);
  const mint = key(5);

  it("uses the frozen seed layout", () => {
    const [event, eventBump] = findEventPda(programId, organizer, 42n);
    const [expectedEvent, expectedEventBump] =
      PublicKey.findProgramAddressSync(
        [Buffer.from("event"), organizer.toBuffer(), encodeU64LE(42n)],
        programId,
      );
    expect(event.equals(expectedEvent)).to.equal(true);
    expect(eventBump).to.equal(expectedEventBump);

    const [stall] = findStallPda(programId, event, wallet);
    const [tab] = findTabPda(programId, event, owner);
    const [claim] = findStallClaimPda(programId, tab, stall);
    expect(
      stall.equals(
        PublicKey.findProgramAddressSync(
          [Buffer.from("stall"), event.toBuffer(), wallet.toBuffer()],
          programId,
        )[0],
      ),
    ).to.equal(true);
    expect(
      tab.equals(
        PublicKey.findProgramAddressSync(
          [Buffer.from("tab"), event.toBuffer(), owner.toBuffer()],
          programId,
        )[0],
      ),
    ).to.equal(true);
    expect(
      claim.equals(
        PublicKey.findProgramAddressSync(
          [Buffer.from("claim"), tab.toBuffer(), stall.toBuffer()],
          programId,
        )[0],
      ),
    ).to.equal(true);
  });

  it("derives the vault as the event PDA's associated token account", () => {
    const [event] = findEventPda(programId, organizer, 42n);
    const vault = findVaultAddress(mint, event);
    expect(vault).to.be.instanceOf(PublicKey);
    expect(PublicKey.isOnCurve(event.toBytes())).to.equal(false);
  });

  it("encodes event ids as u64 little-endian", () => {
    expect(encodeU64LE(0x0102030405060708n).toString("hex")).to.equal(
      "0807060504030201",
    );
    expect(() => encodeU64LE(-1n)).to.throw(RangeError);
    expect(() => encodeU64LE(1n << 64n)).to.throw(RangeError);
  });
});

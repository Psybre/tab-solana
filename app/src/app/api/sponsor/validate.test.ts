import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  AddressLookupTableAccount,
  ComputeBudgetProgram,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
  Transaction,
} from "@solana/web3.js";
import idl from "@tab/idl";
import { describe, expect, it } from "vitest";
import { RequestError } from "../_shared/server-config";
import { validateSponsorTransaction, type SponsorPolicy } from "./validate";

const programId = new PublicKey(idl.address);
const sponsor = Keypair.generate().publicKey;
const owner = Keypair.generate().publicKey;
const event = Keypair.generate().publicKey;
const mint = Keypair.generate().publicKey;
const policy: SponsorPolicy = { sponsor, programId, event, mint };
const blockhash = Keypair.generate().publicKey.toBase58();

const disc = (name: string) => Buffer.from(idl.instructions.find((i) => i.name === name)!.discriminator);
const meta = (pubkey: PublicKey, isSigner = false, isWritable = false) => ({ pubkey, isSigner, isWritable });

function openTab({ payer = sponsor, tabOwner = owner, ev = event, mt = mint } = {}) {
  const amount = Buffer.alloc(8);
  amount.writeBigUInt64LE(50_000_000n);
  const [tab] = PublicKey.findProgramAddressSync([Buffer.from("tab"), ev.toBuffer(), tabOwner.toBuffer()], programId);
  return new TransactionInstruction({
    programId,
    keys: [
      meta(payer, true, true),
      meta(tabOwner, true, false),
      meta(ev),
      meta(mt),
      meta(getAssociatedTokenAddressSync(mt, ev, true), false, true),
      meta(getAssociatedTokenAddressSync(mt, tabOwner), false, true),
      meta(tab, false, true),
      meta(TOKEN_PROGRAM_ID),
      meta(SystemProgram.programId),
    ],
    data: Buffer.concat([disc("open_tab"), amount, Keypair.generate().publicKey.toBuffer()]),
  });
}

function v0(instructions: TransactionInstruction[], payerKey = sponsor, alts: AddressLookupTableAccount[] = []) {
  return new VersionedTransaction(new TransactionMessage({ payerKey, recentBlockhash: blockhash, instructions }).compileToV0Message(alts));
}

function expectRejected(tx: VersionedTransaction, why: RegExp) {
  try {
    validateSponsorTransaction(tx, policy);
  } catch (e) {
    expect(e).toBeInstanceOf(RequestError);
    expect((e as RequestError).status).toBe(403);
    expect((e as Error).message).toMatch(why);
    return;
  }
  throw new Error("expected the sponsor to refuse this transaction");
}

describe("sponsor accepts", () => {
  it("open_tab paid by the sponsor, with compute budget and an ATA for the event mint", () => {
    const tx = v0([
      ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
      ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1_000 }),
      createAssociatedTokenAccountIdempotentInstruction(sponsor, getAssociatedTokenAddressSync(mint, owner), owner, mint),
      openTab(),
    ]);
    expect(validateSponsorTransaction(tx, policy)).toEqual({ subject: owner.toBase58(), kind: "open_tab" });
  });

  it("a client-shaped deposit (200k CU at 1,000 µlamports) and a wallet-set price that stays under the total fee cap", () => {
    expect(validateSponsorTransaction(
      v0([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 1_000 }),
        openTab(),
      ]),
      policy,
    ).kind).toBe("open_tab");
    // 400k CU * 2_000_000 µlamports / 1e6 = 800_000 lamports, exactly the cap.
    expect(validateSponsorTransaction(
      v0([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 2_000_000 }),
        openTab(),
      ]),
      policy,
    ).kind).toBe("open_tab");
    // High unit price, modest limit: 80k * 10_000_000 / 1e6 = 800_000 lamports.
    expect(validateSponsorTransaction(
      v0([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 80_000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 10_000_000 }),
        openTab(),
      ]),
      policy,
    ).kind).toBe("open_tab");
  });

  it("a legacy transaction with only open_tab", () => {
    const legacy = new Transaction({ feePayer: sponsor, recentBlockhash: blockhash }).add(openTab());
    const tx = VersionedTransaction.deserialize(legacy.serialize({ requireAllSignatures: false, verifySignatures: false }));
    expect(validateSponsorTransaction(tx, policy).kind).toBe("open_tab");
  });

  it("refund with the sponsor as caller", () => {
    const [tab] = PublicKey.findProgramAddressSync([Buffer.from("tab"), event.toBuffer(), owner.toBuffer()], programId);
    const refund = new TransactionInstruction({
      programId,
      keys: [meta(sponsor, true, true), meta(event), meta(mint), meta(owner, false, true), meta(tab, false, true), meta(owner, false, true), meta(TOKEN_PROGRAM_ID)],
      data: disc("refund"),
    });
    expect(validateSponsorTransaction(v0([refund]), policy)).toEqual({ subject: tab.toBase58(), kind: "refund" });
  });
});

describe("sponsor rejects", () => {
  it("a foreign instruction: System transfer draining the sponsor", () => {
    const drain = SystemProgram.transfer({ fromPubkey: sponsor, toPubkey: owner, lamports: 1_000_000_000 });
    expectRejected(v0([openTab(), drain]), /not allowed/);
  });

  it("a foreign program, even one that does not touch the sponsor", () => {
    const memo = new TransactionInstruction({ programId: new PublicKey("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"), keys: [], data: Buffer.from("hi") });
    expectRejected(v0([openTab(), memo]), /is not allowed/);
  });

  it("a fee payer other than the sponsor", () => {
    expectRejected(v0([openTab({ payer: owner })], owner), /fee payer/);
  });

  it("other TAB instructions (claim_vouchers, create_event, register_stall)", () => {
    for (const name of ["claim_vouchers", "create_event", "register_stall"]) {
      const ix = new TransactionInstruction({ programId, keys: [meta(owner, true, true)], data: disc(name) });
      expectRejected(v0([ix]), /only the TAB instructions/);
    }
  });

  it("open_tab where the sponsor is the owner, or for another event or mint", () => {
    expectRejected(v0([openTab({ tabOwner: sponsor })]), /tab owner/);
    expectRejected(v0([openTab({ ev: Keypair.generate().publicKey })]), /this event/);
    expectRejected(v0([openTab({ mt: Keypair.generate().publicKey })]), /mint/);
  });

  it("the sponsor in any other account position", () => {
    const ix = openTab();
    ix.keys[5] = meta(sponsor, false, true); // owner_token = sponsor
    expectRejected(v0([ix]), /position that is not allowed/);
  });

  it("ATA creation for another mint, owned by the sponsor, or RecoverNested", () => {
    const other = Keypair.generate().publicKey;
    expectRejected(v0([createAssociatedTokenAccountIdempotentInstruction(sponsor, getAssociatedTokenAddressSync(other, owner), owner, other), openTab()]), /test USDC mint/);
    expectRejected(v0([createAssociatedTokenAccountIdempotentInstruction(sponsor, getAssociatedTokenAddressSync(mint, sponsor), sponsor, mint), openTab()]), /owned by the sponsor/);
    const recover = new TransactionInstruction({ programId: ASSOCIATED_TOKEN_PROGRAM_ID, keys: [], data: Buffer.from([2]) });
    expectRejected(v0([recover, openTab()]), /only associated token account creation/);
  });

  it("a priority fee above the total cap, a compute unit limit above the cap, or heap frame requests", () => {
    // 400k CU * 2_000_003 µlamports / 1e6 = 800_001 lamports > 800_000 cap.
    expectRejected(
      v0([
        ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 }),
        ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 2_000_003 }),
        openTab(),
      ]),
      /priority fee too high/,
    );
    // No explicit limit: default is 200k CU per instruction (price + open_tab = 400k).
    expectRejected(
      v0([ComputeBudgetProgram.setComputeUnitPrice({ microLamports: 2_000_003 }), openTab()]),
      /priority fee too high/,
    );
    expectRejected(v0([ComputeBudgetProgram.setComputeUnitLimit({ units: 400_001 }), openTab()]), /limit above/);
    expectRejected(v0([ComputeBudgetProgram.requestHeapFrame({ bytes: 64 * 1024 }), openTab()]), /not allowed/);
  });

  it("transactions that use address lookup tables", () => {
    const alt = new AddressLookupTableAccount({
      key: Keypair.generate().publicKey,
      state: { deactivationSlot: BigInt("18446744073709551615"), lastExtendedSlot: 0, lastExtendedSlotStartIndex: 0, addresses: [event, mint] },
    });
    expectRejected(v0([openTab()], sponsor, [alt]), /lookup tables/);
  });

  it("only compute budget or ATA instructions (nothing to sponsor)", () => {
    expectRejected(v0([ComputeBudgetProgram.setComputeUnitLimit({ units: 1000 })]), /nothing to sponsor/);
  });

  it("two open_tab instructions", () => {
    expectRejected(v0([openTab(), openTab()]), /only one open_tab/);
  });
});

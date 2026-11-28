import idl from "@tab/idl";
import { signVoucher, VOUCHER_LENGTH } from "@tab/sdk";
import {
  AddressLookupTableAccount,
  Connection,
  Ed25519Program,
  Keypair,
  PACKET_DATA_SIZE,
  PublicKey,
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  type TransactionInstruction,
} from "@solana/web3.js";
import assert from "node:assert/strict";
import nacl from "tweetnacl";
import { describe, it } from "vitest";
import {
  buildClaimInstructions,
  claimAccounts,
  voucherAccounts,
  type ClaimableVoucher,
  type ClaimTarget,
} from "./claim-vouchers";
import { buildEd25519Instruction } from "./ed25519";
import { createTabProgram } from "./tab-program";

const program = createTabProgram(
  new Connection("http://127.0.0.1:1"),
  new PublicKey(idl.address),
);
const key = () => Keypair.generate().publicKey;
const blockhash = key().toBase58();

const target: ClaimTarget = {
  event: {
    address: key(),
    organizer: key(),
    mint: key(),
    vault: key(),
    feeBps: 500,
    settleTs: 2_000_000_000,
  },
  stall: {
    address: key(),
    event: key(),
    wallet: key(),
    name: "Tacos Lupita",
    active: true,
  },
};

function signedVoucher(cumulativeAmount: bigint): ClaimableVoucher {
  const spendKey = Keypair.generate();
  const tab = key();
  return {
    tab,
    spendKey: spendKey.publicKey,
    cumulativeAmount,
    signature: signVoucher(
      {
        event: target.event.address,
        stall: target.stall.address,
        tab,
        cumulativeAmount,
      },
      spendKey.secretKey,
    ),
  };
}

/** Reads the data the way the program does and checks each signature. */
function parseLikeTheProgram(instruction: TransactionInstruction) {
  const { data } = instruction;
  return Array.from({ length: data[0] }, (_, i) => {
    const field = (n: number) => data.readUInt16LE(2 + i * 14 + n * 2);
    assert.deepEqual([field(1), field(3), field(6)], [0xffff, 0xffff, 0xffff]);
    const publicKey = data.subarray(field(2), field(2) + 32);
    const signature = data.subarray(field(0), field(0) + 64);
    const message = data.subarray(field(4), field(4) + field(5));
    assert.ok(nacl.sign.detached.verify(message, signature, publicKey));
    return { publicKey, message };
  });
}

describe("buildEd25519Instruction", () => {
  it("matches web3.js byte for byte with one signature", () => {
    const signed = {
      publicKey: key().toBytes(),
      signature: new Uint8Array(64).fill(9),
      message: Buffer.alloc(VOUCHER_LENGTH, 7),
    };

    const expected = Ed25519Program.createInstructionWithPublicKey(signed);

    assert.deepEqual(buildEd25519Instruction([signed]).data, expected.data);
  });
});

describe("buildClaimInstructions", () => {
  it("verifies voucher i with signature i, right before the claim", async () => {
    const vouchers = [1n, 2n, 3n, 4n].map(signedVoucher);

    const [verification, claim] = await buildClaimInstructions(
      program,
      target,
      vouchers,
    );

    const records = parseLikeTheProgram(verification);
    records.forEach((record, i) => {
      assert.deepEqual(
        new PublicKey(record.publicKey),
        vouchers[i].spendKey,
      );
      assert.equal(record.message.readBigUInt64LE(100), BigInt(i + 1));
    });
    const remaining = claim.keys.slice(-8);
    vouchers.forEach((voucher, i) => {
      const [tab, stallClaim] = voucherAccounts(
        program.programId,
        target.stall.address,
        voucher.tab,
      );
      assert.ok(remaining[2 * i].pubkey.equals(tab));
      assert.ok(remaining[2 * i + 1].pubkey.equals(stallClaim));
      assert.ok(remaining[2 * i].isWritable);
    });
    assert.ok(claim.programId.equals(program.programId));
  });

  it("fits 2 vouchers in a legacy transaction", async () => {
    const instructions = await buildClaimInstructions(
      program,
      target,
      [1n, 2n].map(signedVoucher),
    );

    const size = new Transaction({
      feePayer: target.stall.wallet,
      blockhash,
      lastValidBlockHeight: 1,
    })
      .add(...instructions)
      .serialize({ requireAllSignatures: false }).length;

    assert.ok(size <= PACKET_DATA_SIZE, `${size} bytes`);
  });

  it("fits 4 vouchers in a v0 transaction with a lookup table", async () => {
    const vouchers = [1n, 2n, 3n, 4n].map(signedVoucher);
    const instructions = await buildClaimInstructions(program, target, vouchers);
    const { wallet, ...fixed } = claimAccounts(target);
    const table = new AddressLookupTableAccount({
      key: key(),
      state: {
        deactivationSlot: 2n ** 64n - 1n,
        lastExtendedSlot: 0,
        lastExtendedSlotStartIndex: 0,
        addresses: [
          ...Object.values(fixed),
          ...vouchers.flatMap((v) =>
            voucherAccounts(program.programId, target.stall.address, v.tab),
          ),
        ],
      },
    });

    const message = new TransactionMessage({
      payerKey: wallet,
      recentBlockhash: blockhash,
      instructions,
    }).compileToV0Message([table]);
    const size = new VersionedTransaction(message).serialize().length;

    // T07 measured 1,194 bytes on a local validator.
    assert.equal(size, 1_194);
  });
});

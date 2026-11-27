import { expect } from "chai";
import * as anchor from "@anchor-lang/core";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccount,
  createMint,
  getAccount,
  getAssociatedTokenAddressSync,
  mintTo,
} from "@solana/spl-token";
import {
  Ed25519Program,
  Keypair,
  PublicKey,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  SystemProgram,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";
import nacl from "tweetnacl";
import {
  findEventPda,
  findStallClaimPda,
  findStallPda,
  findTabPda,
  findVaultAddress,
} from "../sdk/pda";
import { encodeVoucher, signVoucher } from "../sdk/voucher";

const USDC = 1_000_000n;
const EVENT_FEE_BPS = 500;

type Program = anchor.Program<any>;
type SpendKey = nacl.SignKeyPair;

interface EventFixture {
  eventId: bigint;
  event: PublicKey;
  mint: PublicKey;
  vault: PublicKey;
  organizerToken: PublicKey;
  settleTs: number;
}

interface StallFixture {
  wallet: Keypair;
  stall: PublicKey;
  token: PublicKey;
}

interface TabFixture {
  owner: Keypair;
  ownerToken: PublicKey;
  tab: PublicKey;
  spend: SpendKey;
}

describe("TAB program", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.Tab as Program;
  const payer = provider.wallet.payer as Keypair;
  let nextEventId = BigInt(Date.now());

  async function airdrop(address: PublicKey, sol = 2): Promise<void> {
    const signature = await provider.connection.requestAirdrop(
      address,
      sol * anchor.web3.LAMPORTS_PER_SOL,
    );
    const latest = await provider.connection.getLatestBlockhash();
    await provider.connection.confirmTransaction(
      { signature, ...latest },
      "confirmed",
    );
  }

  async function createEventFixture(
    settleAfterSeconds = 60,
    feeBps = EVENT_FEE_BPS,
  ): Promise<EventFixture> {
    const eventId = nextEventId++;
    const now = Math.floor(Date.now() / 1000);
    const settleTs = now + settleAfterSeconds;
    const mint = await createMint(
      provider.connection,
      payer,
      payer.publicKey,
      null,
      6,
    );
    const [event] = findEventPda(program.programId, payer.publicKey, eventId);
    const vault = findVaultAddress(mint, event);
    const organizerToken = await createAssociatedTokenAccount(
      provider.connection,
      payer,
      mint,
      payer.publicKey,
    );

    await program.methods
      .createEvent(
        new anchor.BN(eventId.toString()),
        feeBps,
        new anchor.BN(now + 1),
        new anchor.BN(settleTs),
      )
      .accountsStrict({
        organizer: payer.publicKey,
        event,
        mint,
        vault,
        tokenProgram: TOKEN_PROGRAM_ID,
        associatedTokenProgram: ASSOCIATED_TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .rpc();

    return { eventId, event, mint, vault, organizerToken, settleTs };
  }

  async function registerStall(
    fixture: EventFixture,
    name: string,
  ): Promise<StallFixture> {
    const wallet = Keypair.generate();
    await airdrop(wallet.publicKey);
    const [stall] = findStallPda(
      program.programId,
      fixture.event,
      wallet.publicKey,
    );
    const token = await createAssociatedTokenAccount(
      provider.connection,
      payer,
      fixture.mint,
      wallet.publicKey,
    );
    await program.methods
      .registerStall(name)
      .accountsStrict({
        organizer: payer.publicKey,
        event: fixture.event,
        wallet: wallet.publicKey,
        stall,
        systemProgram: SystemProgram.programId,
      })
      .rpc();
    return { wallet, stall, token };
  }

  async function openTab(
    fixture: EventFixture,
    amount: bigint,
  ): Promise<TabFixture> {
    const owner = Keypair.generate();
    const spend = nacl.sign.keyPair();
    await airdrop(owner.publicKey);
    const ownerToken = await createAssociatedTokenAccount(
      provider.connection,
      payer,
      fixture.mint,
      owner.publicKey,
    );
    await mintTo(
      provider.connection,
      payer,
      fixture.mint,
      ownerToken,
      payer,
      amount,
    );
    const [tab] = findTabPda(
      program.programId,
      fixture.event,
      owner.publicKey,
    );
    await program.methods
      .openTab(new anchor.BN(amount.toString()), new PublicKey(spend.publicKey))
      .accountsStrict({
        payer: payer.publicKey,
        owner: owner.publicKey,
        event: fixture.event,
        mint: fixture.mint,
        vault: fixture.vault,
        ownerToken,
        tab,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .signers([owner])
      .rpc();
    return { owner, ownerToken, tab, spend };
  }

  function voucher(
    fixture: EventFixture,
    stall: StallFixture,
    tab: TabFixture,
    cumulativeAmount: bigint,
    spend = tab.spend,
    fields: Partial<{
      event: PublicKey;
      stall: PublicKey;
      tab: PublicKey;
      signedAmount: bigint;
    }> = {},
  ): {
    message: Buffer;
    signature: Uint8Array;
    publicKey: Uint8Array;
    cumulativeAmount: bigint;
  } {
    const signedFields = {
      event: fields.event ?? fixture.event,
      stall: fields.stall ?? stall.stall,
      tab: fields.tab ?? tab.tab,
      cumulativeAmount: fields.signedAmount ?? cumulativeAmount,
    };
    return {
      message: encodeVoucher(signedFields),
      signature: signVoucher(signedFields, spend.secretKey),
      publicKey: spend.publicKey,
      cumulativeAmount,
    };
  }

  async function claimInstruction(
    fixture: EventFixture,
    stall: StallFixture,
    tab: TabFixture,
    cumulativeAmount: bigint,
  ): Promise<TransactionInstruction> {
    const [claim] = findStallClaimPda(program.programId, tab.tab, stall.stall);
    return program.methods
      .claimVouchers([
        { cumulativeAmount: new anchor.BN(cumulativeAmount.toString()) },
      ])
      .accountsStrict({
        wallet: stall.wallet.publicKey,
        event: fixture.event,
        stall: stall.stall,
        mint: fixture.mint,
        vault: fixture.vault,
        stallToken: stall.token,
        organizerToken: fixture.organizerToken,
        instructions: SYSVAR_INSTRUCTIONS_PUBKEY,
        tokenProgram: TOKEN_PROGRAM_ID,
        systemProgram: SystemProgram.programId,
      })
      .remainingAccounts([
        { pubkey: tab.tab, isWritable: true, isSigner: false },
        { pubkey: claim, isWritable: true, isSigner: false },
      ])
      .instruction();
  }

  async function sendClaim(
    fixture: EventFixture,
    stall: StallFixture,
    tab: TabFixture,
    signed: {
      message: Buffer;
      signature: Uint8Array;
      publicKey: Uint8Array;
      cumulativeAmount: bigint;
    },
    options: { omitEd25519?: boolean; mutateEd25519?: (data: Buffer) => void } = {},
  ): Promise<string> {
    const transaction = new Transaction();
    if (!options.omitEd25519) {
      const ed25519 = Ed25519Program.createInstructionWithPublicKey({
        publicKey: signed.publicKey,
        message: signed.message,
        signature: signed.signature,
      });
      options.mutateEd25519?.(ed25519.data);
      transaction.add(ed25519);
    }
    transaction.add(
      await claimInstruction(
        fixture,
        stall,
        tab,
        signed.cumulativeAmount,
      ),
    );
    return provider.sendAndConfirm(transaction, [stall.wallet]);
  }

  async function expectFailure(
    action: Promise<unknown>,
    expected: string,
  ): Promise<void> {
    try {
      await action;
      expect.fail(`expected transaction to fail with ${expected}`);
    } catch (error) {
      expect(String(error)).to.include(expected);
    }
  }

  async function tokenAmount(address: PublicKey): Promise<bigint> {
    return (await getAccount(provider.connection, address)).amount;
  }

  async function waitUntil(unixTimestamp: number): Promise<void> {
    const delay = unixTimestamp * 1000 - Date.now() + 1_100;
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
  }

  describe("happy path and refunds", () => {
    it("opens 50, claims 20 across two stalls, splits fees, and refunds 30", async () => {
      const event = await createEventFixture(8);
      const tacos = await registerStall(event, "Tacos Lupita");
      const bar = await registerStall(event, "Bar Central");
      const tab = await openTab(event, 50n * USDC);

      await sendClaim(event, tacos, tab, voucher(event, tacos, tab, 12n * USDC));
      await sendClaim(event, bar, tab, voucher(event, bar, tab, 8n * USDC));

      expect(await tokenAmount(tacos.token)).to.equal(11_400_000n);
      expect(await tokenAmount(bar.token)).to.equal(7_600_000n);
      expect(await tokenAmount(event.organizerToken)).to.equal(1_000_000n);
      expect(await tokenAmount(event.vault)).to.equal(30n * USDC);

      await waitUntil(event.settleTs);
      const stranger = Keypair.generate();
      await airdrop(stranger.publicKey);
      await program.methods
        .refund()
        .accountsStrict({
          caller: stranger.publicKey,
          event: event.event,
          mint: event.mint,
          vault: event.vault,
          tab: tab.tab,
          ownerToken: tab.ownerToken,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .signers([stranger])
        .rpc();

      expect(await tokenAmount(tab.ownerToken)).to.equal(30n * USDC);
      expect(await tokenAmount(event.vault)).to.equal(0n);
      await expectFailure(
        program.methods
          .refund()
          .accountsStrict({
            caller: stranger.publicKey,
            event: event.event,
            mint: event.mint,
            vault: event.vault,
            tab: tab.tab,
            ownerToken: tab.ownerToken,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .signers([stranger])
          .rpc(),
        "AlreadyRefunded",
      );
    });

    it("rejects a refund before settle_ts", async () => {
      const event = await createEventFixture(60);
      const tab = await openTab(event, USDC);
      await expectFailure(
        program.methods
          .refund()
          .accountsStrict({
            caller: payer.publicKey,
            event: event.event,
            mint: event.mint,
            vault: event.vault,
            tab: tab.tab,
            ownerToken: tab.ownerToken,
            tokenProgram: TOKEN_PROGRAM_ID,
          })
          .rpc(),
        "SettleTimeNotReached",
      );
    });
  });

  describe("signature and voucher validation", () => {
    let event: EventFixture;
    let otherEvent: EventFixture;
    let stall: StallFixture;
    let otherStall: StallFixture;

    beforeEach(async () => {
      event = await createEventFixture();
      otherEvent = await createEventFixture();
      stall = await registerStall(event, "Tacos Lupita");
      otherStall = await registerStall(event, "Bar Central");
    });

    it("accepts a voucher signed in JavaScript", async () => {
      const tab = await openTab(event, 10n * USDC);
      await sendClaim(event, stall, tab, voucher(event, stall, tab, USDC));
      expect(await tokenAmount(stall.token)).to.equal(950_000n);
    });

    it("rejects a signature from a different key", async () => {
      const tab = await openTab(event, 10n * USDC);
      await expectFailure(
        sendClaim(
          event,
          stall,
          tab,
          voucher(event, stall, tab, USDC, nacl.sign.keyPair()),
        ),
        "WrongSpendKey",
      );
    });

    it("rejects vouchers for another stall or event", async () => {
      const tabA = await openTab(event, 10n * USDC);
      await expectFailure(
        sendClaim(
          event,
          stall,
          tabA,
          voucher(event, stall, tabA, USDC, tabA.spend, {
            stall: otherStall.stall,
          }),
        ),
        "VoucherMismatch",
      );

      const tabB = await openTab(event, 10n * USDC);
      await expectFailure(
        sendClaim(
          event,
          stall,
          tabB,
          voucher(event, stall, tabB, USDC, tabB.spend, {
            event: otherEvent.event,
          }),
        ),
        "VoucherMismatch",
      );
    });

    it("rejects non-inline Ed25519 offsets", async () => {
      const tab = await openTab(event, 10n * USDC);
      await expectFailure(
        sendClaim(event, stall, tab, voucher(event, stall, tab, USDC), {
          mutateEd25519(data) {
            data.writeUInt16LE(0, 4);
          },
        }),
        "Ed25519DataNotInline",
      );
    });

    it("rejects a signed message that differs byte-for-byte", async () => {
      const tab = await openTab(event, 10n * USDC);
      await expectFailure(
        sendClaim(
          event,
          stall,
          tab,
          voucher(event, stall, tab, 2n * USDC, tab.spend, {
            signedAmount: USDC,
          }),
        ),
        "VoucherMismatch",
      );
    });

    it("rejects a claim without the immediately preceding Ed25519 instruction", async () => {
      const tab = await openTab(event, 10n * USDC);
      await expectFailure(
        sendClaim(event, stall, tab, voucher(event, stall, tab, USDC), {
          omitEd25519: true,
        }),
        "MissingEd25519Instruction",
      );
    });
  });

  describe("amounts and double spending", () => {
    it("rejects the same voucher twice and a lower cumulative voucher", async () => {
      const event = await createEventFixture();
      const stall = await registerStall(event, "Tacos Lupita");
      const tab = await openTab(event, 10n * USDC);
      await sendClaim(event, stall, tab, voucher(event, stall, tab, 5n * USDC));
      await expectFailure(
        sendClaim(event, stall, tab, voucher(event, stall, tab, 5n * USDC)),
        "NothingToClaim",
      );
      await expectFailure(
        sendClaim(event, stall, tab, voucher(event, stall, tab, 4n * USDC)),
        "NothingToClaim",
      );
    });

    it("caps the second stall at the remaining balance and emits Shortfall 20", async () => {
      const event = await createEventFixture();
      const stallA = await registerStall(event, "Tacos Lupita");
      const stallB = await registerStall(event, "Bar Central");
      const tab = await openTab(event, 50n * USDC);
      await sendClaim(event, stallA, tab, voucher(event, stallA, tab, 40n * USDC));
      const signature = await sendClaim(
        event,
        stallB,
        tab,
        voucher(event, stallB, tab, 30n * USDC),
      );

      expect(await tokenAmount(stallB.token)).to.equal(9_500_000n);
      const transaction = await provider.connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      const decoded = transaction?.meta?.logMessages
        ?.filter((log) => log.startsWith("Program data: "))
        .map((log) => program.coder.events.decode(log.slice(14)))
        .find((eventData) => eventData?.name.toLowerCase() === "shortfall");
      expect(decoded).to.not.equal(undefined);
      expect(decoded?.data.missing.toString()).to.equal((20n * USDC).toString());
    });

    it("rounds every fee down without creating or losing base units", async () => {
      for (const amount of [1n, 19n, 20n, 3_000_000n]) {
        const event = await createEventFixture();
        const stall = await registerStall(event, `Rounding ${amount}`);
        const tab = await openTab(event, amount);
        await sendClaim(event, stall, tab, voucher(event, stall, tab, amount));
        const fee = (amount * BigInt(EVENT_FEE_BPS)) / 10_000n;
        expect(await tokenAmount(stall.token)).to.equal(amount - fee);
        expect(await tokenAmount(event.organizerToken)).to.equal(fee);
        expect(await tokenAmount(event.vault)).to.equal(0n);
      }
    });
  });

  describe("closing and custody", () => {
    it("rejects claims after settle_ts", async () => {
      const event = await createEventFixture(8);
      const stall = await registerStall(event, "Late Stall");
      const tab = await openTab(event, USDC);
      await waitUntil(event.settleTs);
      await expectFailure(
        sendClaim(event, stall, tab, voucher(event, stall, tab, USDC)),
        "EventSettled",
      );
    });

    it("exposes no organizer withdrawal instruction", () => {
      const instructionNames = program.idl.instructions.map(
        (instruction: { name: string }) => instruction.name,
      );
      expect(instructionNames).to.have.members([
        "claimVouchers",
        "createEvent",
        "openTab",
        "refund",
        "registerStall",
      ]);
      expect(
        instructionNames.some((name: string) =>
          /withdraw|sweep|closeVault/i.test(name),
        ),
      ).to.equal(false);
    });
  });
});

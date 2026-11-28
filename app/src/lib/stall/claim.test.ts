import { BN } from "@anchor-lang/core";
import idl from "@tab/idl";
import { signVoucher } from "@tab/sdk";
import {
  AddressLookupTableAccount,
  Connection,
  Keypair,
  PublicKey,
  Transaction,
  VersionedTransaction,
} from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { UnconfirmedTransactionError } from "../confirm-signature";
import { createMemoryStore } from "../memory-store";
import {
  claimAccounts,
  voucherAccounts,
  type ClaimTarget,
} from "../program/claim-vouchers";
import { createTabProgram } from "../program/tab-program";
import type { SendTransaction } from "../send-instructions";
import { claimPendingVouchers, mergeReports } from "./claim";
import {
  loadLookupTableAddress,
  saveLookupTableAddress,
  saveVoucher,
  type StallScope,
} from "./stall-store";

const programId = new PublicKey(idl.address);
const key = () => Keypair.generate().publicKey;

type Failure = "too-large" | "rejected" | "unconfirmed";

interface Options {
  customers: number;
  settleTs?: number;
  savedTable?: boolean;
  /** What the wallet does with the n-th claim (from 0) of `size` vouchers. */
  onClaim?: (size: number, attempt: number) => Failure | undefined;
  /** Answers every non-claim transaction (lookup table setup). */
  onSetup?: () => Failure | undefined;
  shortfallLogs?: string[];
}

function failWith(failure: Failure): never {
  if (failure === "unconfirmed") {
    throw new UnconfirmedTransactionError("signature");
  }
  throw new Error(
    failure === "rejected"
      ? "User rejected the request."
      : "Transaction too large",
  );
}

/** Voucher count and tabs of a claim, read from its Ed25519 data. */
function claimedTabs(transaction: Transaction | VersionedTransaction) {
  const data =
    transaction instanceof VersionedTransaction
      ? Buffer.from(transaction.message.compiledInstructions[0].data)
      : transaction.instructions[0].data;
  const isClaim =
    transaction instanceof VersionedTransaction
      ? transaction.message.compiledInstructions.length === 2
      : transaction.instructions[1]?.programId.equals(programId);
  if (!isClaim) {
    return null;
  }
  return Array.from({ length: data[0] }, (_, i) => {
    const message = data.readUInt16LE(2 + i * 14 + 8);
    return new PublicKey(data.subarray(message + 68, message + 100));
  });
}

/** A chain and a wallet that the test controls. */
function setUp(options: Options) {
  const scope: StallScope = { program: programId, event: key(), stall: key() };
  const target: ClaimTarget = {
    event: {
      address: scope.event,
      organizer: key(),
      mint: key(),
      vault: key(),
      feeBps: 500,
      settleTs: options.settleTs ?? 4_000_000_000,
    },
    stall: {
      address: scope.stall,
      event: scope.event,
      wallet: key(),
      name: "Tacos Lupita",
      active: true,
    },
  };
  const connection = new Connection("http://127.0.0.1:1");
  const program = createTabProgram(connection, programId);
  const store = createMemoryStore();
  const customers = Array.from({ length: options.customers }, () => {
    const spend = Keypair.generate();
    const tab = key();
    const fields = { ...scope, tab, cumulativeAmount: 3n };
    saveVoucher(store, scope, {
      tab,
      cumulativeAmount: 3n,
      signature: signVoucher(fields, spend.secretKey),
    });
    return { tab, spendKey: spend.publicKey };
  });
  const paid = new Set<string>();
  const claimAttempts: number[] = [];
  let setupPrompts = 0;

  const claimPdaTab = new Map(
    customers.map(({ tab }) => [
      voucherAccounts(programId, scope.stall, tab)[1].toBase58(),
      tab.toBase58(),
    ]),
  );
  const tableAddress = key();
  const fixed = Object.values(claimAccounts(target)).filter(
    (address) => !address.equals(target.stall.wallet),
  );
  const tableAddresses = [
    ...fixed,
    ...customers.flatMap(({ tab }) =>
      voucherAccounts(programId, scope.stall, tab),
    ),
  ];
  if (options.savedTable ?? true) {
    saveLookupTableAddress(store, scope, tableAddress);
  }

  const fake = {
    getProgramAccounts: async () =>
      Promise.all(
        customers.map(async ({ tab, spendKey }) => ({
          pubkey: tab,
          account: {
            data: await program.coder.accounts.encode("tab", {
              event: scope.event,
              owner: key(),
              spendKey,
              deposited: new BN(100),
              claimedTotal: new BN(paid.has(tab.toBase58()) ? 3 : 0),
              refunded: false,
              bump: 1,
            }),
          },
        })),
      ),
    getMultipleAccountsInfo: async (addresses: PublicKey[]) =>
      addresses.map((address) => {
        const tab = claimPdaTab.get(address.toBase58());
        if (!tab) return { owner: key(), data: Buffer.alloc(165) };
        if (!paid.has(tab)) return null;
        const data = Buffer.alloc(17);
        data.writeBigUInt64LE(3n, 8);
        return { owner: programId, data };
      }),
    getAddressLookupTable: async () => ({
      context: { slot: 1 },
      value:
        (options.savedTable ?? true)
          ? new AddressLookupTableAccount({
              key: tableAddress,
              state: {
                deactivationSlot: 2n ** 64n - 1n,
                lastExtendedSlot: 0,
                lastExtendedSlotStartIndex: 0,
                addresses: tableAddresses.slice(0, 256),
              },
            })
          : null,
    }),
    getSlot: async () => 100,
    getLatestBlockhash: async () => ({
      blockhash: key().toBase58(),
      lastValidBlockHeight: 10,
    }),
    getBlockHeight: async () => 1,
    getSignatureStatuses: async () => ({
      context: { slot: 1 },
      value: [{ err: null, confirmationStatus: "confirmed" }],
    }),
    getTransaction: async () => ({
      meta: { logMessages: options.shortfallLogs ?? [] },
    }),
  };
  Object.assign(connection, fake);

  const sendTransaction = (async (
    transaction: Transaction | VersionedTransaction,
  ) => {
    const tabs = claimedTabs(transaction);
    if (!tabs) {
      setupPrompts += 1;
      const failure = options.onSetup?.();
      if (failure) failWith(failure);
      return "setup";
    }
    const failure = options.onClaim?.(tabs.length, claimAttempts.length);
    claimAttempts.push(tabs.length);
    if (failure) failWith(failure);
    tabs.forEach((tab) => paid.add(tab.toBase58()));
    return `claim-${claimAttempts.length}`;
  }) as SendTransaction;

  return {
    claim: () =>
      claimPendingVouchers({
        program,
        sendTransaction,
        store,
        scope,
        target,
        retryDelayMs: 0,
      }),
    claimAttempts,
    setupPrompts: () => setupPrompts,
    savedTableAddress: () => loadLookupTableAddress(store, scope),
  };
}

describe("claimPendingVouchers", () => {
  it("claims in batches of 4 through the lookup table", async () => {
    const chain = setUp({ customers: 6 });

    const report = await chain.claim();

    assert.deepEqual(chain.claimAttempts, [4, 2]);
    assert.equal(report.claimedVouchers, 6);
    assert.equal(report.failure, null);
  });

  it("shrinks the batch when the biggest one cannot be sent", async () => {
    const chain = setUp({
      customers: 4,
      onClaim: (size) => (size === 4 ? "too-large" : undefined),
    });

    const report = await chain.claim();

    assert.deepEqual(chain.claimAttempts, [4, 3, 1]);
    assert.equal(report.claimedVouchers, 4);
    assert.equal(report.failure, null);
  });

  it("does not retry the same transaction shape", async () => {
    const chain = setUp({ customers: 3, onClaim: () => "too-large" });

    const report = await chain.claim();

    assert.deepEqual(chain.claimAttempts, [3, 2, 1]);
    assert.match(report.failure!, /too large/);
  });

  it("stops as soon as the person rejects the signature", async () => {
    const chain = setUp({ customers: 4, onClaim: () => "rejected" });

    const report = await chain.claim();

    assert.deepEqual(chain.claimAttempts, [4]);
    assert.match(report.failure!, /rejected/);
  });

  it("keeps what earlier batches paid when a later one fails", async () => {
    const chain = setUp({
      customers: 6,
      onClaim: (_size, attempt) => (attempt === 1 ? "rejected" : undefined),
    });

    const report = await chain.claim();

    assert.equal(report.claimedVouchers, 4);
    assert.match(report.failure!, /rejected/);
  });

  it("says it cannot know what an unconfirmed batch paid", async () => {
    const chain = setUp({ customers: 6, onClaim: () => "unconfirmed" });

    const report = await chain.claim();

    assert.deepEqual(chain.claimAttempts, [4]);
    assert.equal(report.shortfallsUnknown, true);
    assert.match(report.failure!, /could not be confirmed/);
  });

  it("asks for nothing once the event has settled", async () => {
    const chain = setUp({ customers: 4, settleTs: 1 });

    await assert.rejects(chain.claim(), /closed/);
    assert.deepEqual(chain.claimAttempts, []);
    assert.equal(chain.setupPrompts(), 0);
  });

  it("claims at most one table's worth of vouchers per run", async () => {
    const chain = setUp({ customers: 125 });

    const report = await chain.claim();

    assert.equal(report.claimedVouchers, 123);
  });

  it("does not ask again after the table signature is rejected", async () => {
    const chain = setUp({
      customers: 4,
      savedTable: false,
      onSetup: () => "rejected",
    });

    await assert.rejects(chain.claim(), /rejected/);
    assert.equal(chain.setupPrompts(), 1);
    assert.deepEqual(chain.claimAttempts, []);
  });
});

describe("mergeReports", () => {
  const report = {
    claimedVouchers: 4,
    shortfalls: [{ tab: key(), missing: 6n }],
    shortfallsUnknown: false,
    failure: "stopped",
  };
  const nothingToDo = {
    claimedVouchers: 0,
    shortfalls: [],
    shortfallsUnknown: false,
    failure: null,
  };

  it("keeps earlier unpaid amounts and clears an old failure", () => {
    assert.deepEqual(mergeReports(report, nothingToDo), {
      ...report,
      failure: null,
    });
    assert.deepEqual(mergeReports(null, report), report);
  });
});

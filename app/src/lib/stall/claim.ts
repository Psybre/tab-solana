/** Claims every pending voucher on Solana once the stall is back online. */
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import type { AddressLookupTableAccount } from "@solana/web3.js";
import { UnconfirmedTransactionError } from "../confirm-signature";
import type { KeyValueStore } from "../json-store";
import { hasSettled } from "../program/accounts";
import {
  buildClaimInstructions,
  claimAccounts,
  voucherAccounts,
  type ClaimTarget,
} from "../program/claim-vouchers";
import {
  MAX_TABLE_ADDRESSES,
  prepareLookupTable,
} from "../program/lookup-table";
import { readShortfalls, type Shortfall } from "../program/shortfalls";
import type { TabProgram } from "../program/tab-program";
import { retry } from "../retry";
import { sendInstructions, type SendTransaction } from "../send-instructions";
import { isWalletRejection } from "../wallet-errors";
import { withTimeout } from "../with-timeout";
import { updateSnapshot } from "./preload";
import {
  loadLookupTableAddress,
  loadVoucherBook,
  saveLookupTableAddress,
  type StallScope,
} from "./stall-store";
import { pendingVouchers, type PendingVoucher } from "./vouchers";

/** The most vouchers per transaction, measured in T07. */
export const LEGACY_BATCH_SIZE = 2;
export const LOOKUP_TABLE_BATCH_SIZE = 4;

/** The network is often not usable yet in the first seconds after "online". */
const FIRST_READ_ATTEMPTS = 3;
const FIRST_READ_RETRY_MS = 2_000;

export interface ClaimDeps {
  program: TabProgram;
  sendTransaction: SendTransaction;
  store: KeyValueStore;
  scope: StallScope;
  target: ClaimTarget;
  retryDelayMs?: number;
}

export interface ClaimReport {
  claimedVouchers: number;
  shortfalls: Shortfall[];
  /** Set when what some claim paid could not be read. */
  shortfallsUnknown: boolean;
  /** Why claiming stopped before everything was claimed. */
  failure: string | null;
}

/** Keeps earlier warnings: money left unpaid must not vanish from the screen. */
export function mergeReports(
  previous: ClaimReport | null,
  next: ClaimReport,
): ClaimReport {
  if (!previous) {
    return next;
  }
  return {
    claimedVouchers: next.claimedVouchers || previous.claimedVouchers,
    shortfalls: [...previous.shortfalls, ...next.shortfalls],
    shortfallsUnknown: previous.shortfallsUnknown || next.shortfallsUnknown,
    failure: next.failure,
  };
}

/** The stall and the organizer need token accounts to be paid into. */
async function ensureTokenAccounts({
  program,
  sendTransaction,
  target,
}: ClaimDeps): Promise<void> {
  const { connection } = program.provider;
  const { mint, organizer } = target.event;
  const { wallet } = target.stall;
  const accounts = [wallet, organizer].map((owner) => ({
    owner,
    address: getAssociatedTokenAddressSync(mint, owner),
  }));
  const existing = await withTimeout(
    connection.getMultipleAccountsInfo(accounts.map((a) => a.address)),
  );
  const instructions = accounts
    .filter((_, index) => !existing[index])
    .map(({ owner, address }) =>
      createAssociatedTokenAccountIdempotentInstruction(
        wallet,
        address,
        owner,
        mint,
      ),
    );
  if (instructions.length > 0) {
    await sendInstructions(connection, sendTransaction, wallet, instructions);
  }
}

/** The signer cannot come from a lookup table; the other claim accounts can. */
function tableAccounts(target: ClaimTarget) {
  const { wallet, ...fixed } = claimAccounts(target);
  return { wallet, fixed: Object.values(fixed) };
}

/** One table's worth: two accounts per voucher, besides the fixed ones. */
function maxVouchersPerRun(target: ClaimTarget): number {
  return Math.floor(
    (MAX_TABLE_ADDRESSES - tableAccounts(target).fixed.length) / 2,
  );
}

/**
 * A lookup table is only worth its extra signature when it saves one: up to two
 * vouchers fit a legacy transaction anyway. `undefined` means "go without".
 */
async function lookupTableFor(
  { program, sendTransaction, store, scope, target }: ClaimDeps,
  pending: PendingVoucher[],
): Promise<AddressLookupTableAccount | undefined> {
  if (pending.length <= LEGACY_BATCH_SIZE) {
    return undefined;
  }
  const { wallet, fixed } = tableAccounts(target);
  try {
    return await prepareLookupTable({
      connection: program.provider.connection,
      sendTransaction,
      authority: wallet,
      savedAddress: loadLookupTableAddress(store, scope),
      addresses: [
        ...fixed,
        ...pending.flatMap((voucher) =>
          voucherAccounts(scope.program, scope.stall, voucher.tab),
        ),
      ],
      onCreated: (address) => saveLookupTableAddress(store, scope, address),
    });
  } catch (error) {
    // Asking for another signature would ignore a "no", and a lost network
    // would lose the next transaction too.
    if (
      isWalletRejection(error) ||
      error instanceof UnconfirmedTransactionError
    ) {
      throw error;
    }
    // T07: small legacy batches always work.
    return undefined;
  }
}

interface BatchPlan {
  size: number;
  lookupTable?: AddressLookupTableAccount;
}

/**
 * Transaction shapes to try, preferred first. A 4-voucher claim has only 38
 * spare bytes, and a wallet may add instructions of its own.
 */
function batchPlans(lookupTable?: AddressLookupTableAccount): BatchPlan[] {
  const legacy = [{ size: LEGACY_BATCH_SIZE }, { size: 1 }];
  return lookupTable
    ? [
        { size: LOOKUP_TABLE_BATCH_SIZE, lookupTable },
        { size: LOOKUP_TABLE_BATCH_SIZE - 1, lookupTable },
        ...legacy,
      ]
    : legacy;
}

/** The plans that would send something different after `count` vouchers failed. */
function fallbacksAfter(plans: BatchPlan[], count: number): BatchPlan[] {
  const [failed, ...rest] = plans;
  return rest.filter(
    (plan) => plan.lookupTable !== failed.lookupTable || plan.size < count,
  );
}

async function claimBatch(
  { program, sendTransaction, target }: ClaimDeps,
  batch: PendingVoucher[],
  lookupTable: AddressLookupTableAccount | undefined,
  report: ClaimReport,
): Promise<void> {
  const signature = await sendInstructions(
    program.provider.connection,
    sendTransaction,
    target.stall.wallet,
    await buildClaimInstructions(program, target, batch),
    { lookupTables: lookupTable && [lookupTable] },
  );
  report.claimedVouchers += batch.length;
  const shortfalls = await readShortfalls(program, signature);
  report.shortfalls.push(...(shortfalls ?? []));
  report.shortfallsUnknown ||= shortfalls === null;
}

/** Re-reads the chain and returns what is still unpaid. */
async function readPending({
  program,
  store,
  scope,
}: ClaimDeps): Promise<PendingVoucher[]> {
  const snapshot = await updateSnapshot(program, store, scope);
  return pendingVouchers(loadVoucherBook(store, scope), snapshot);
}

async function claimInBatches(
  deps: ClaimDeps,
  vouchers: PendingVoucher[],
  allPlans: BatchPlan[],
  report: ClaimReport,
): Promise<void> {
  let queue = vouchers;
  let plans = allPlans;
  while (queue.length > 0) {
    const [{ size, lookupTable }] = plans;
    const batch = queue.slice(0, size);
    try {
      await claimBatch(deps, batch, lookupTable, report);
      queue = queue.slice(batch.length);
    } catch (error) {
      if (error instanceof UnconfirmedTransactionError) {
        report.shortfallsUnknown = true;
        throw error;
      }
      const fallbacks = fallbacksAfter(plans, batch.length);
      if (isWalletRejection(error) || fallbacks.length === 0) {
        throw error;
      }
      // Before asking to sign again: this stops if the network is gone, and
      // drops anything that was paid after all.
      const unpaid = await readPending(deps).catch(() => {
        throw error;
      });
      const queued = new Set(queue.map((voucher) => voucher.tab.toBase58()));
      const remaining = unpaid.filter((v) => queued.has(v.tab.toBase58()));
      report.shortfallsUnknown ||= remaining.length < queue.length;
      queue = remaining;
      plans = fallbacks;
    }
  }
}

/**
 * Throws if nothing could be started. Once claiming has begun it always returns
 * a report, so that what was paid, and what was not, is never lost.
 */
export async function claimPendingVouchers(
  deps: ClaimDeps,
): Promise<ClaimReport> {
  const report: ClaimReport = {
    claimedVouchers: 0,
    shortfalls: [],
    shortfallsUnknown: false,
    failure: null,
  };

  // The chain first: an earlier claim may have landed without us knowing.
  const pending = await retry(
    () => readPending(deps),
    FIRST_READ_ATTEMPTS,
    deps.retryDelayMs ?? FIRST_READ_RETRY_MS,
  );
  if (pending.length === 0) {
    return report;
  }
  if (hasSettled(deps.target.event.settleTs)) {
    throw new Error(
      "This event has closed: these vouchers can no longer be claimed.",
    );
  }

  // The rest, if any, goes in the next run.
  const vouchers = pending.slice(0, maxVouchersPerRun(deps.target));
  await ensureTokenAccounts(deps);
  const plans = batchPlans(await lookupTableFor(deps, vouchers));

  try {
    await claimInBatches(deps, vouchers, plans, report);
  } catch (error) {
    report.failure = (error as Error).message;
  } finally {
    // Records what was paid, including a batch whose confirmation was lost.
    await readPending(deps).catch(() => {});
  }
  return report;
}

/** Claims every pending voucher on Solana once the stall is back online. */
import {
  createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import type { AddressLookupTableAccount } from "@solana/web3.js";
import type { KeyValueStore } from "../json-store";
import {
  buildClaimInstructions,
  claimAccounts,
  voucherAccounts,
  type ClaimTarget,
} from "../program/claim-vouchers";
import { prepareLookupTable } from "../program/lookup-table";
import { readShortfalls, type Shortfall } from "../program/shortfalls";
import type { TabProgram } from "../program/tab-program";
import { sendInstructions, type SendTransaction } from "../send-instructions";
import { withTimeout } from "../with-timeout";
import { chunk, updateSnapshot } from "./preload";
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

export interface ClaimDeps {
  program: TabProgram;
  sendTransaction: SendTransaction;
  store: KeyValueStore;
  scope: StallScope;
  target: ClaimTarget;
}

export interface ClaimReport {
  claimedVouchers: number;
  shortfalls: Shortfall[];
  /** Set when some claim's logs could not be read. */
  shortfallsUnknown: boolean;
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
  // The signer cannot come from a lookup table.
  const { wallet, ...fixed } = claimAccounts(target);
  try {
    return await prepareLookupTable({
      connection: program.provider.connection,
      sendTransaction,
      authority: wallet,
      savedAddress: loadLookupTableAddress(store, scope),
      addresses: [
        ...Object.values(fixed),
        ...pending.flatMap((voucher) =>
          voucherAccounts(scope.program, scope.stall, voucher.tab),
        ),
      ],
      onCreated: (address) => saveLookupTableAddress(store, scope, address),
    });
  } catch {
    // T07: small legacy batches always work.
    return undefined;
  }
}

export async function claimPendingVouchers(
  deps: ClaimDeps,
): Promise<ClaimReport> {
  const { program, sendTransaction, store, scope, target } = deps;
  const refresh = () => updateSnapshot(program, store, scope);

  // The chain first: an earlier claim may have landed without us knowing.
  const snapshot = await refresh();
  const pending = pendingVouchers(loadVoucherBook(store, scope), snapshot);
  const report: ClaimReport = {
    claimedVouchers: 0,
    shortfalls: [],
    shortfallsUnknown: false,
  };
  if (pending.length === 0) {
    return report;
  }

  await ensureTokenAccounts(deps);
  const lookupTable = await lookupTableFor(deps, pending);
  const batchSize = lookupTable ? LOOKUP_TABLE_BATCH_SIZE : LEGACY_BATCH_SIZE;

  try {
    for (const batch of chunk(pending, batchSize)) {
      const signature = await sendInstructions(
        program.provider.connection,
        sendTransaction,
        target.stall.wallet,
        await buildClaimInstructions(program, target, batch),
        lookupTable && [lookupTable],
      );
      report.claimedVouchers += batch.length;
      const shortfalls = await readShortfalls(program, signature);
      report.shortfalls.push(...(shortfalls ?? []));
      report.shortfallsUnknown ||= shortfalls === null;
    }
  } finally {
    // Records what was paid, including a batch whose confirmation was lost.
    await refresh().catch(() => {});
  }
  return report;
}

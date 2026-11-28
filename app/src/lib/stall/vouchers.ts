/** Rules for accepting a voucher with no connection, and what is left to claim. */
import { verifyVoucher } from "@tab/sdk";
import type { KeyValueStore } from "../json-store";
import { parseVoucher, PayloadError } from "../qr-payloads";
import type { ClaimableVoucher } from "../program/claim-vouchers";
import { formatUsdc } from "../usdc";
import {
  loadSnapshot,
  loadVoucherBook,
  saveVoucher,
  type PreloadedTab,
  type StallScope,
  type TabSnapshot,
  type VoucherBook,
} from "./stall-store";

export interface PendingVoucher extends ClaimableVoucher {
  /** Accepted by the stall and not yet paid on chain. */
  owed: bigint;
}

export function pendingVouchers(
  book: VoucherBook,
  snapshot: TabSnapshot | null,
): PendingVoucher[] {
  const pending: PendingVoucher[] = [];
  for (const [address, voucher] of book) {
    const tab = snapshot?.tabs.get(address);
    if (tab && voucher.cumulativeAmount > tab.stallClaimed) {
      pending.push({
        ...voucher,
        spendKey: tab.spendKey,
        owed: voucher.cumulativeAmount - tab.stallClaimed,
      });
    }
  }
  return pending;
}

export interface AcceptanceContext {
  /** The amount of the order on screen. */
  orderAmount: bigint;
  /** Most this stall accepts from one tab before claiming. */
  offlineCap: bigint;
  /** The event's `settle_ts`; vouchers cannot be claimed from then on. */
  settleTs: number;
  /** Current time in Unix seconds. */
  now: number;
}

export interface Acceptance {
  received: bigint;
  /** The voucher also pays an earlier one this stall never scanned. */
  includesEarlier: boolean;
}

function reject(message: string): never {
  throw new PayloadError(message);
}

function checkBalanceAndCap(
  tab: PreloadedTab,
  cumulativeAmount: bigint,
  offlineCap: bigint,
): void {
  const unclaimed = cumulativeAmount - tab.stallClaimed;
  const balance = tab.deposited - tab.claimedTotal;
  if (unclaimed > balance) {
    reject(
      `Not enough balance: this tab had ${formatUsdc(balance)} USDC left at the last update.`,
    );
  }
  if (unclaimed > offlineCap) {
    reject(
      `Over the offline limit: ${formatUsdc(unclaimed)} USDC unclaimed, and the limit is ${formatUsdc(offlineCap)} USDC per customer. Claim first.`,
    );
  }
}

/**
 * Verifies a scanned voucher without any network and saves it. It returns only
 * after saving, so "Paid" is never shown for a voucher that could be lost.
 * Throws a `PayloadError` that explains any rejection.
 */
export function acceptVoucher(
  store: KeyValueStore,
  scope: StallScope,
  payload: string,
  { orderAmount, offlineCap, settleTs, now }: AcceptanceContext,
): Acceptance {
  const voucher = parseVoucher(payload);
  if (now >= settleTs) {
    reject("This event has closed: vouchers can no longer be claimed.");
  }
  if (!voucher.event.equals(scope.event)) {
    reject("This voucher is for a different event.");
  }
  if (!voucher.stall.equals(scope.stall)) {
    reject("This voucher is for a different stall.");
  }

  const address = voucher.tab.toBase58();
  const tab = loadSnapshot(store, scope)?.tabs.get(address);
  if (!tab) {
    reject("Unknown customer: connect to the internet and update open tabs.");
  }
  if (tab.refunded) {
    reject("This tab has already been refunded.");
  }
  if (!verifyVoucher(voucher, voucher.signature, tab.spendKey)) {
    reject("The signature is not valid for this tab.");
  }

  const held = loadVoucherBook(store, scope).get(address)?.cumulativeAmount;
  const lastSeen =
    held !== undefined && held > tab.stallClaimed ? held : tab.stallClaimed;
  if (voucher.cumulativeAmount <= lastSeen) {
    reject("This voucher was already used.");
  }
  const received = voucher.cumulativeAmount - lastSeen;
  if (received < orderAmount) {
    reject(
      `This voucher pays ${formatUsdc(received)} USDC, less than the ${formatUsdc(orderAmount)} USDC order.`,
    );
  }
  checkBalanceAndCap(tab, voucher.cumulativeAmount, offlineCap);

  saveVoucher(store, scope, {
    tab: voucher.tab,
    cumulativeAmount: voucher.cumulativeAmount,
    signature: voucher.signature,
  });
  return { received, includesEarlier: received > orderAmount };
}

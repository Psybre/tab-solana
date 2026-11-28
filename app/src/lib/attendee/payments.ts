/** Rules for spending a tab with signed vouchers. */
import { findTabPda, signVoucher } from "@tab/sdk";
import type { PublicKey } from "@solana/web3.js";
import type { KeyValueStore } from "../json-store";
import {
  PayloadError,
  type OrderPayload,
  type VoucherPayload,
} from "../qr-payloads";
import { formatUsdc } from "../usdc";
import {
  loadLedger,
  loadSpendKey,
  savePayment,
  type PaymentLedger,
  type StallPayment,
  type TabScope,
} from "./attendee-store";

/** The on-chain totals of a tab, as last seen by this phone. */
export interface TabTotals {
  deposited: bigint;
  claimedTotal: bigint;
}

export function totalSigned(ledger: PaymentLedger): bigint {
  let total = 0n;
  for (const payment of ledger.values()) {
    total += payment.cumulativeAmount;
  }
  return total;
}

/**
 * What can still be spent. Signed vouchers count as spent even before stalls
 * claim them, which may happen much later when they are offline.
 */
export function availableBalance(
  tab: TabTotals,
  ledger: PaymentLedger,
): bigint {
  const signed = totalSigned(ledger);
  const committed = signed > tab.claimedTotal ? signed : tab.claimedTotal;
  return tab.deposited > committed ? tab.deposited - committed : 0n;
}

/** What limits a new payment, besides the order itself. */
export interface SpendingContext {
  /** `spendKey` is the only key stalls will accept for this tab. */
  tab: TabTotals & { spendKey: PublicKey };
  /** The event's `settle_ts`; stalls cannot claim from then on. */
  settleTs: number;
  /** Current time in Unix seconds. */
  now: number;
}

export function assertOrderPayable(
  order: OrderPayload,
  context: Omit<SpendingContext, "tab"> & {
    event: PublicKey;
    available: bigint;
  },
): void {
  if (context.now >= context.settleTs) {
    throw new PayloadError("This event has closed: payments are over.");
  }
  if (!order.event.equals(context.event)) {
    throw new PayloadError("This order belongs to a different event.");
  }
  if (order.amount > context.available) {
    throw new PayloadError(
      `Not enough balance: the order is ${formatUsdc(order.amount)} USDC and you have ${formatUsdc(context.available)} USDC.`,
    );
  }
}

export function voucherFor(
  scope: TabScope,
  payment: StallPayment,
): VoucherPayload {
  const [tab] = findTabPda(scope.program, scope.event, scope.owner);
  return {
    event: scope.event,
    stall: payment.stall,
    tab,
    cumulativeAmount: payment.cumulativeAmount,
    signature: payment.signature,
  };
}

/**
 * Signs the voucher that pays `order`. It reads the ledger from storage, not
 * from screen state, and saves the new total before returning, so a voucher is
 * never shown without being remembered.
 */
export function signPayment(
  store: KeyValueStore,
  scope: TabScope,
  order: OrderPayload,
  { tab, settleTs, now }: SpendingContext,
): VoucherPayload {
  const spendKey = loadSpendKey(store, scope);
  if (!spendKey?.publicKey.equals(tab.spendKey)) {
    throw new Error("This phone does not have the spend key for this tab.");
  }

  const ledger = loadLedger(store, scope);
  assertOrderPayable(order, {
    event: scope.event,
    available: availableBalance(tab, ledger),
    settleTs,
    now,
  });

  const previous =
    ledger.get(order.stall.toBase58())?.cumulativeAmount ?? 0n;
  const cumulativeAmount = previous + order.amount;
  const [tabAddress] = findTabPda(scope.program, scope.event, scope.owner);
  const signature = signVoucher(
    {
      event: scope.event,
      stall: order.stall,
      tab: tabAddress,
      cumulativeAmount,
    },
    spendKey.secretKey,
  );

  const payment: StallPayment = {
    stall: order.stall,
    stallName: order.stallName,
    cumulativeAmount,
    lastAmount: order.amount,
    signature,
  };
  savePayment(store, scope, payment);
  return voucherFor(scope, payment);
}

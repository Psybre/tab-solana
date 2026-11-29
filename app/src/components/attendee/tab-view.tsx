"use client";

import { findTabPda } from "@tab/sdk";
import { useState } from "react";
import {
  resolveOrderStall,
  type ResolvedOrder,
} from "@/lib/attendee/attendee-tab";
import {
  loadLedger,
  type StallPayment,
  type TabScope,
} from "@/lib/attendee/attendee-store";
import {
  assertOrderPayable,
  availableBalance,
  signPayment,
  totalSigned,
  voucherFor,
} from "@/lib/attendee/payments";
import {
  checkSpendGuard,
  loadSpendGuard,
  saveSpendGuard,
  type SpendGuardConfig,
} from "@/lib/attendee/spend-guard";
import { formatDateTime } from "@/lib/format-date";
import type { AccountReader } from "@/lib/program/account-reader";
import type { EventAccount, TabAccount } from "@/lib/program/accounts";
import type { TabProgram } from "@/lib/program/tab-program";
import { parseOrder } from "@/lib/qr-payloads";
import { Button } from "../button";
import { Notice } from "../notice";
import { BalanceSummary } from "./balance-summary";
import { PayPanel, type ShownVoucher } from "./pay-panel";
import { ReceiptCard } from "./receipt-card";
import { SpendGuardPanel } from "./spend-guard-panel";

const nowInSeconds = () => Math.floor(Date.now() / 1000);

interface TabViewProps {
  program: TabProgram;
  reader: AccountReader;
  scope: TabScope;
  event: EventAccount;
  tab: TabAccount;
  canSign: boolean;
  isClosed: boolean;
  onRefresh: () => void;
}

export function TabView({
  program,
  reader,
  scope,
  event,
  tab,
  canSign,
  isClosed,
  onRefresh,
}: TabViewProps) {
  const [ledger, setLedger] = useState(() => loadLedger(reader.store, scope));
  const [tabPda] = findTabPda(scope.program, scope.event, scope.owner);
  const tabKey = tabPda.toBase58();
  const [spendGuard, setSpendGuard] = useState<SpendGuardConfig>(() =>
    loadSpendGuard(tabKey),
  );
  const available = availableBalance(tab, ledger);
  const refundDate = formatDateTime(event.settleTs);

  function updateSpendGuard(next: SpendGuardConfig) {
    setSpendGuard(next);
    saveSpendGuard(tabKey, next);
  }

  function evaluateGuard({ order }: ResolvedOrder) {
    const previous = ledger.get(order.stall.toBase58());
    return checkSpendGuard(spendGuard, {
      amount: order.amount,
      available,
      stallCumulativeBefore: previous?.cumulativeAmount ?? 0n,
      stallName: order.stallName,
    });
  }

  async function checkOrder(payload: string): Promise<ResolvedOrder> {
    const order = parseOrder(payload);
    assertOrderPayable(order, {
      event: scope.event,
      available,
      settleTs: event.settleTs,
      now: nowInSeconds(),
    });
    return resolveOrderStall(program, reader, order);
  }

  function pay({ order }: ResolvedOrder): ShownVoucher {
    const voucher = signPayment(reader.store, scope, order, {
      tab,
      settleTs: event.settleTs,
      now: nowInSeconds(),
    });
    setLedger(loadLedger(reader.store, scope));
    return { voucher, stallName: order.stallName, amount: order.amount };
  }

  const showAgain = (payment: StallPayment): ShownVoucher => ({
    voucher: voucherFor(scope, payment),
    stallName: payment.stallName,
    amount: payment.lastAmount,
  });

  return (
    <>
      <BalanceSummary
        available={tab.refunded ? 0n : available}
        deposited={tab.deposited}
        paid={totalSigned(ledger)}
        claimed={tab.claimedTotal}
      />

      {tab.refunded ? (
        <Notice>
          This tab has been refunded: the leftover is back in your wallet.
        </Notice>
      ) : isClosed ? (
        <Notice>
          This event has closed. The leftover can now be refunded to your wallet.
        </Notice>
      ) : !canSign ? (
        <Notice tone="warning">
          This phone cannot pay from this tab: its spend key was created on
          another device or browser. The leftover can still be refunded to your
          wallet after {refundDate}.
        </Notice>
      ) : (
        <PayPanel
          payments={[...ledger.values()]}
          onOrder={checkOrder}
          onConfirm={pay}
          onShowAgain={showAgain}
          checkGuard={evaluateGuard}
        />
      )}

      {!tab.refunded && !isClosed && canSign && (
        <SpendGuardPanel config={spendGuard} onChange={updateSpendGuard} />
      )}

      <ReceiptCard
        tabAddress={tabKey}
        ownerAddress={tab.owner.toBase58()}
        deposited={tab.deposited}
        paid={totalSigned(ledger)}
        claimed={tab.claimedTotal}
        available={available}
        refunded={tab.refunded}
        payments={[...ledger.values()]}
      />

      <Button variant="secondary" onClick={onRefresh}>
        Refresh from Solana
      </Button>
    </>
  );
}

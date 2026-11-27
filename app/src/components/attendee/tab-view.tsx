"use client";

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
import { formatDateTime } from "@/lib/format-date";
import type { AccountReader } from "@/lib/program/account-reader";
import type { EventAccount, TabAccount } from "@/lib/program/accounts";
import type { TabProgram } from "@/lib/program/tab-program";
import { parseOrder } from "@/lib/qr-payloads";
import { Button } from "../button";
import { Notice } from "../notice";
import { BalanceSummary } from "./balance-summary";
import { PayPanel, type ShownVoucher } from "./pay-panel";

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
  const available = availableBalance(tab, ledger);
  const refundDate = formatDateTime(event.settleTs);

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
        />
      )}

      <Button variant="secondary" onClick={onRefresh}>
        Refresh from Solana
      </Button>
    </>
  );
}

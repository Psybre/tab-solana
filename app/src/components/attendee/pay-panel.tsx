"use client";

import { useState } from "react";
import type { ResolvedOrder } from "@/lib/attendee/attendee-tab";
import type { StallPayment } from "@/lib/attendee/attendee-store";
import { serializeVoucher, type VoucherPayload } from "@/lib/qr-payloads";
import { formatUsdc } from "@/lib/usdc";
import { Button } from "../button";
import { DebugPayloadBox } from "../debug-payload-box";
import { Notice } from "../notice";
import { PayloadQr } from "../payload-qr";
import { QrScannerView } from "../qr-scanner-view";

/** A signed voucher on screen, waiting for the stall to scan it. */
export interface ShownVoucher {
  voucher: VoucherPayload;
  stallName: string;
  amount: bigint;
}

type Step =
  | { name: "idle" }
  | { name: "scanning" }
  | { name: "checking" }
  | { name: "confirm"; resolved: ResolvedOrder }
  | { name: "voucher"; shown: ShownVoucher };

interface PayPanelProps {
  payments: StallPayment[];
  /** Validates a scanned order; throws with a message for the user. */
  onOrder: (payload: string) => Promise<ResolvedOrder>;
  onConfirm: (resolved: ResolvedOrder) => ShownVoucher;
  onShowAgain: (payment: StallPayment) => ShownVoucher;
}

export function PayPanel({
  payments,
  onOrder,
  onConfirm,
  onShowAgain,
}: PayPanelProps) {
  const [step, setStep] = useState<Step>({ name: "idle" });
  const [error, setError] = useState<string | null>(null);
  const goHome = () => setStep({ name: "idle" });

  async function handlePayload(payload: string) {
    setError(null);
    setStep({ name: "checking" });
    try {
      setStep({ name: "confirm", resolved: await onOrder(payload) });
    } catch (cause) {
      goHome();
      setError((cause as Error).message);
    }
  }

  function handleConfirm(resolved: ResolvedOrder) {
    try {
      setStep({ name: "voucher", shown: onConfirm(resolved) });
    } catch (cause) {
      goHome();
      setError((cause as Error).message);
    }
  }

  if (step.name === "scanning") {
    return <QrScannerView onScan={handlePayload} onCancel={goHome} />;
  }

  if (step.name === "checking") {
    return <Notice>Checking the order…</Notice>;
  }

  if (step.name === "confirm") {
    const { order, verified } = step.resolved;
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-2xl font-semibold">
          Pay {formatUsdc(order.amount)} USDC to {order.stallName}
        </h2>
        {!verified && (
          <Notice tone="warning">
            No connection: the stall name comes from the QR code and could not be
            checked.
          </Notice>
        )}
        <Button onClick={() => handleConfirm(step.resolved)}>Confirm</Button>
        <Button variant="secondary" onClick={goHome}>
          Cancel
        </Button>
      </section>
    );
  }

  if (step.name === "voucher") {
    const { voucher, stallName, amount } = step.shown;
    return (
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">
          Show this to {stallName}: {formatUsdc(amount)} USDC
        </h2>
        <PayloadQr
          value={serializeVoucher(voucher)}
          label={`Voucher for ${stallName}`}
        />
        <Button onClick={goHome}>Done</Button>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-3">
      {error && <Notice tone="error">{error}</Notice>}
      <Button onClick={() => setStep({ name: "scanning" })}>
        Scan order QR
      </Button>
      <DebugPayloadBox onSubmit={handlePayload} />
      {payments.length > 0 && (
        <>
          <h2 className="mt-2 text-sm font-medium">
            Paid stalls: show the last code again, at no extra charge
          </h2>
          <ul className="flex flex-col gap-2">
            {payments.map((payment) => (
              <li key={payment.stall.toBase58()}>
                <Button
                  variant="secondary"
                  className="flex w-full items-center justify-between gap-3 text-left"
                  onClick={() =>
                    setStep({ name: "voucher", shown: onShowAgain(payment) })
                  }
                >
                  <span>{payment.stallName}</span>
                  <span className="text-sm text-foreground/70">
                    {formatUsdc(payment.cumulativeAmount)} USDC in total
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { ResolvedOrder } from "@/lib/attendee/attendee-tab";
import type { StallPayment } from "@/lib/attendee/attendee-store";
import type { SpendGuardViolation } from "@/lib/attendee/spend-guard";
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

function orderFromUrl(): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  return new URLSearchParams(window.location.search).get("order");
}

interface PayPanelProps {
  payments: StallPayment[];
  /** Validates a scanned order; throws with a message for the user. */
  onOrder: (payload: string) => Promise<ResolvedOrder>;
  onConfirm: (resolved: ResolvedOrder) => ShownVoucher;
  onShowAgain: (payment: StallPayment) => ShownVoucher;
  /** Optional local Spend Guard check evaluated before signing a voucher. */
  checkGuard?: (resolved: ResolvedOrder) => SpendGuardViolation | null;
}

export function PayPanel({
  payments,
  onOrder,
  onConfirm,
  onShowAgain,
  checkGuard,
}: PayPanelProps) {
  // An order QR scanned with the phone camera opens /attendee?order=<json>.
  const [linkedOrder] = useState(orderFromUrl);
  const [step, setStep] = useState<Step>(() =>
    linkedOrder ? { name: "checking" } : { name: "idle" },
  );
  const [error, setError] = useState<string | null>(null);
  const [overrideGuard, setOverrideGuard] = useState(false);
  const goHome = () => {
    setOverrideGuard(false);
    setStep({ name: "idle" });
  };
  const checkLinkedOrder = useEffectEvent((payload: string) => {
    onOrder(payload).then(
      (resolved) => setStep({ name: "confirm", resolved }),
      (cause: unknown) => {
        goHome();
        setError((cause as Error).message);
      },
    );
  });

  useEffect(() => {
    if (!linkedOrder) {
      return;
    }
    // Drop it from the address bar so a reload does not ask to pay again.
    const url = new URL(window.location.href);
    url.searchParams.delete("order");
    window.history.replaceState(null, "", url);
    checkLinkedOrder(linkedOrder);
  }, [linkedOrder]);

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
    const violation = checkGuard ? checkGuard(step.resolved) : null;
    const blocked = violation !== null && !overrideGuard;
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
        {violation && (
          <Notice tone="error">{violation.message}</Notice>
        )}
        <Button
          disabled={blocked}
          onClick={() => handleConfirm(step.resolved)}
        >
          {blocked ? "Blocked by Spend Guard" : "Confirm"}
        </Button>
        {blocked && (
          <Button
            variant="secondary"
            onClick={() => setOverrideGuard(true)}
          >
            Unlock this payment anyway
          </Button>
        )}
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

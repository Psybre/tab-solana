"use client";

import { useState, type FormEvent } from "react";
import { orderLink, type OrderPayload } from "@/lib/qr-payloads";
import type { Acceptance } from "@/lib/stall/vouchers";
import { formatUsdc, parseUsdc } from "@/lib/usdc";
import { AmountField } from "../amount-field";
import { Button } from "../button";
import { DebugPayloadBox } from "../debug-payload-box";
import { Notice } from "../notice";
import { PayloadQr } from "../payload-qr";
import { QrScannerView } from "../qr-scanner-view";

type Step =
  | { name: "amount" }
  | { name: "order" | "scanning"; order: OrderPayload }
  | { name: "paid"; acceptance: Acceptance };

interface OrderPanelProps {
  /** Builds the order for an amount. */
  createOrder: (amount: bigint) => OrderPayload;
  /** Verifies and saves a voucher; throws with the reason to reject it. */
  onVoucher: (payload: string, orderAmount: bigint) => Acceptance;
}

function AmountStep({ onSubmit }: { onSubmit: (amount: bigint) => void }) {
  const [text, setText] = useState("");
  const amount = parseUsdc(text);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount !== null) {
      onSubmit(amount);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <AmountField
        label="Order amount in USDC"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="8"
      />
      <Button type="submit" disabled={amount === null}>
        Show order QR
      </Button>
    </form>
  );
}

export function OrderPanel({ createOrder, onVoucher }: OrderPanelProps) {
  const [step, setStep] = useState<Step>({ name: "amount" });
  const [error, setError] = useState<string | null>(null);

  function startOver() {
    setError(null);
    setStep({ name: "amount" });
  }

  function receive(order: OrderPayload, payload: string) {
    try {
      setStep({
        name: "paid",
        acceptance: onVoucher(payload, order.amount),
      });
      setError(null);
    } catch (cause) {
      setStep({ name: "order", order });
      setError((cause as Error).message);
    }
  }

  if (step.name === "amount") {
    return (
      <AmountStep
        onSubmit={(amount) =>
          setStep({ name: "order", order: createOrder(amount) })
        }
      />
    );
  }

  if (step.name === "paid") {
    const { received, includesEarlier } = step.acceptance;
    return (
      <section className="flex flex-col gap-3">
        <div
          role="status"
          className="rounded-2xl border border-[#14F195]/40 bg-[#14F195]/15 p-6 text-center text-[#14F195] backdrop-blur-md"
        >
          <p className="text-4xl font-bold tracking-tight">Paid</p>
          <p className="mt-1 font-mono text-lg text-white tabular-nums">
            {formatUsdc(received)} USDC received
          </p>
        </div>
        {includesEarlier && (
          <Notice tone="warning">
            This includes an earlier payment from this customer that was never
            scanned here.
          </Notice>
        )}
        <Button onClick={startOver}>New order</Button>
      </section>
    );
  }

  const { order } = step;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">
        Order: {formatUsdc(order.amount)} USDC
      </h2>
      {error && <Notice tone="error">Not paid. {error}</Notice>}
      {step.name === "scanning" ? (
        <QrScannerView
          onScan={(payload) => receive(order, payload)}
          onCancel={() => setStep({ name: "order", order })}
        />
      ) : (
        <>
          <PayloadQr
            value={orderLink(window.location.origin, order)}
            label={`Order for ${formatUsdc(order.amount)} USDC`}
          />
          <Button onClick={() => setStep({ name: "scanning", order })}>
            Scan the customer&apos;s code
          </Button>
          <DebugPayloadBox onSubmit={(payload) => receive(order, payload)} />
          <Button variant="secondary" onClick={startOver}>
            Cancel order
          </Button>
        </>
      )}
    </section>
  );
}

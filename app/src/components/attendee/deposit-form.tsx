"use client";

import { useState, type FormEvent } from "react";
import { formatDateTime } from "@/lib/format-date";
import { parseUsdc } from "@/lib/usdc";
import { AmountField } from "../amount-field";
import { Button } from "../button";
import { Notice } from "../notice";

interface DepositFormProps {
  /** The event's `settle_ts`, from when leftovers can be refunded. */
  settleTs: number;
  onDeposit: (amount: bigint) => Promise<void>;
}

/** `?amount=50` (from the entrance QR) pre-fills the deposit. */
function amountFromUrl(): string {
  if (typeof window === "undefined") {
    return "";
  }
  const raw = new URLSearchParams(window.location.search).get("amount") ?? "";
  return parseUsdc(raw) === null ? "" : raw;
}

export function DepositForm({ settleTs, onDeposit }: DepositFormProps) {
  const [text, setText] = useState(amountFromUrl);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = parseUsdc(text);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (amount === null || isSending) {
      return;
    }
    setIsSending(true);
    setError(null);
    try {
      await onDeposit(amount);
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-panel-aurora flex flex-col gap-4 rounded-3xl p-5"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-white">Open your tab</h2>
        <span className="rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#14F195]">
          0 SOL gas
        </span>
      </div>
      {/* Shown before depositing: the money stays in the vault until then. */}
      <Notice>
        Stalls can charge your tab until {formatDateTime(settleTs)}. From then
        on, whatever is left can be refunded, only to your wallet.
      </Notice>
      <AmountField
        label="Amount in test USDC"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="50"
      />
      <Button type="submit" disabled={amount === null || isSending}>
        {isSending ? "Waiting for confirmation…" : "Deposit"}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

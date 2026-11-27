"use client";

import { useId, useState, type FormEvent } from "react";
import { formatDateTime } from "@/lib/format-date";
import { parseUsdc } from "@/lib/usdc";
import { Button } from "../button";
import { Notice } from "../notice";

interface DepositFormProps {
  /** The event's `settle_ts`, from when leftovers can be refunded. */
  settleTs: number;
  onDeposit: (amount: bigint) => Promise<void>;
}

export function DepositForm({ settleTs, onDeposit }: DepositFormProps) {
  const inputId = useId();
  const [text, setText] = useState("");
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
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Open your tab</h2>
      {/* Shown before depositing: the money stays in the vault until then. */}
      <Notice>
        Stalls can charge your tab until {formatDateTime(settleTs)}. From then
        on, whatever is left can be refunded, only to your wallet.
      </Notice>
      <label htmlFor={inputId} className="text-sm font-medium">
        Amount in test USDC
      </label>
      <input
        id={inputId}
        value={text}
        onChange={(event) => setText(event.target.value)}
        inputMode="decimal"
        autoComplete="off"
        placeholder="50"
        className="min-h-12 rounded border border-foreground/25 bg-transparent px-3 text-lg"
      />
      <Button type="submit" disabled={amount === null || isSending}>
        {isSending ? "Waiting for confirmation…" : "Deposit"}
      </Button>
      {error && <Notice tone="error">{error}</Notice>}
    </form>
  );
}

"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState } from "react";
import { EVENT_ADDRESS } from "@/lib/config";
import { buildEntranceUrl, DEFAULT_ENTRANCE_AMOUNT } from "../../api/solana-pay/solana-pay";

const PRESET_AMOUNTS = ["25", "50", "100"] as const;

export function EntranceQrView() {
  const [amount, setAmount] = useState<string>(DEFAULT_ENTRANCE_AMOUNT);
  const [origin] = useState<string>(() =>
    typeof window !== "undefined"
      ? window.location.origin
      : "https://tab-solana.vercel.app",
  );

  // A plain https link, so any camera or Google Lens can open it. It opens the
  // attendee page inside Phantom, which creates the spend key on the phone.
  const solanaPayUri = useMemo(
    () => buildEntranceUrl(origin, amount),
    [origin, amount],
  );

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Entrance QR (Solana Pay)
          </h1>
          <p className="text-sm text-foreground/65">
            Print this poster for the festival entrance. Any phone camera opens
            TAB in Phantom with a {amount} USDC deposit ready.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className="min-h-9 inline-flex items-center rounded-lg border border-foreground/20 px-3 text-xs font-medium hover:bg-foreground/5"
          >
            ← Dashboard
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-9 cursor-pointer rounded-lg bg-foreground px-3.5 text-xs font-medium text-background hover:opacity-90"
          >
            Print QR
          </button>
        </div>
      </header>

      {/* Preset amount selector (hidden on print) */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <span className="text-xs font-medium text-foreground/60">
          Deposit preset:
        </span>
        {PRESET_AMOUNTS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setAmount(preset)}
            aria-pressed={amount === preset}
            className={`min-h-9 cursor-pointer rounded-lg border px-3 font-mono text-xs font-medium transition-colors ${
              amount === preset
                ? "border-foreground bg-foreground text-background"
                : "border-foreground/20 hover:bg-foreground/5"
            }`}
          >
            {preset} USDC
          </button>
        ))}
      </div>

      {/* Printable entrance poster card */}
      <section
        aria-label="Printable Solana Pay entrance poster"
        className="mx-auto flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-foreground/15 bg-white p-6 text-center text-neutral-950 shadow-sm print:max-w-none print:border-2 print:border-black print:p-8 print:shadow-none"
      >
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xs font-semibold uppercase tracking-widest text-neutral-500">
            TAB · Solana Devnet
          </span>
          <h2 className="text-2xl font-bold tracking-tight">
            Open Your Festival Tab
          </h2>
          <p className="text-sm text-neutral-600">
            Scan with your phone camera to deposit{" "}
            <strong className="font-mono">{amount} USDC</strong> (0 SOL gas).
            Needs the Phantom app.
          </p>
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <QRCodeSVG
            value={solanaPayUri}
            title={`Open a ${amount} USDC TAB in Phantom`}
            size={260}
            level="M"
            marginSize={2}
            className="h-auto w-full max-w-[260px]"
          />
        </div>

        <div className="flex flex-col gap-1 text-xs text-neutral-600">
          <p>
            Funds stay in a custody-free Solana vault. Leftover balance returns
            automatically after the event.
          </p>
          {EVENT_ADDRESS && (
            <p className="font-mono text-[10px] text-neutral-400">
              Event: {EVENT_ADDRESS.toBase58()}
            </p>
          )}
        </div>
      </section>

      <details className="rounded-xl border border-foreground/10 p-3 text-xs text-foreground/65 print:hidden">
        <summary className="cursor-pointer font-medium">
          Entrance link (for testing)
        </summary>
        <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-[11px]">
          {solanaPayUri}
        </pre>
      </details>
    </div>
  );
}

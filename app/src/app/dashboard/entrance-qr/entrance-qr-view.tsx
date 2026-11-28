"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useMemo, useState, useSyncExternalStore } from "react";
import { EVENT_ADDRESS } from "@/lib/config";
import {
  buildEntranceUrl,
  DEFAULT_ENTRANCE_AMOUNT,
} from "../../api/solana-pay/solana-pay";

const PRESET_AMOUNTS = ["25", "50", "100"] as const;
const PRODUCTION_ORIGIN = "https://tab-solana.vercel.app";

const subscribeNoop = () => () => {};
const getClientOrigin = () => {
  const { hostname, origin } = window.location;
  // A phone cannot reach localhost: default to the live Vercel URL when viewed locally.
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    return PRODUCTION_ORIGIN;
  }
  return origin;
};
const getServerOrigin = () => PRODUCTION_ORIGIN;

export function EntranceQrView() {
  const [amount, setAmount] = useState<string>(DEFAULT_ENTRANCE_AMOUNT);
  const origin = useSyncExternalStore(
    subscribeNoop,
    getClientOrigin,
    getServerOrigin,
  );

  // A plain https link, so any camera or Google Lens can open it. It opens the
  // attendee page inside Phantom, which creates the spend key on the phone.
  const entranceUri = useMemo(
    () => buildEntranceUrl(origin, amount),
    [origin, amount],
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Entrance QR
          </h1>
          <p className="text-sm text-white/60">
            Print this poster for the festival entrance. Any phone camera opens
            TAB in Phantom with a {amount} USDC deposit ready.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className="min-h-9 inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] px-4 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:border-white/30 hover:bg-white/[0.09]"
          >
            ← Dashboard
          </Link>
          <button
            type="button"
            onClick={() => window.print()}
            className="solana-cta min-h-9 cursor-pointer rounded-full border border-white/15 px-4 text-xs font-semibold transition-all"
          >
            Print QR
          </button>
        </div>
      </header>

      {/* Preset amount selector (hidden on print) */}
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <span className="text-xs font-medium text-white/55">
          Deposit preset:
        </span>
        {PRESET_AMOUNTS.map((preset) => (
          <button
            key={preset}
            type="button"
            onClick={() => setAmount(preset)}
            aria-pressed={amount === preset}
            className={`min-h-9 cursor-pointer rounded-full border px-4 font-mono text-xs font-medium transition-all ${
              amount === preset
                ? "border-[#14F195]/50 bg-[#14F195]/15 text-[#14F195]"
                : "border-white/15 bg-white/[0.04] text-white/75 hover:border-white/30 hover:text-white"
            }`}
          >
            {preset} USDC
          </button>
        ))}
      </div>

      {/* Printable entrance poster card */}
      <section
        aria-label="Printable entrance poster"
        className="mx-auto flex w-full max-w-sm flex-col items-center gap-5 rounded-3xl border border-white/15 bg-white p-6 text-center text-neutral-950 shadow-[0_24px_60px_rgba(0,0,0,0.65)] print:max-w-none print:rounded-none print:border-2 print:border-black print:p-8 print:shadow-none"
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

        <div className="rounded-2xl border border-neutral-200 bg-white p-4">
          <QRCodeSVG
            value={entranceUri}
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

      <details className="glass-panel rounded-2xl p-3.5 text-xs text-white/65 print:hidden">
        <summary className="cursor-pointer font-medium text-white/85">
          Entrance link (for testing)
        </summary>
        <pre className="mt-2 whitespace-pre-wrap break-all font-mono text-[11px] text-white/70">
          {entranceUri}
        </pre>
      </details>
    </div>
  );
}

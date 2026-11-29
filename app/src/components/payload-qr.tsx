"use client";

import { QRCodeSVG } from "qrcode.react";
import { Suspense } from "react";
import { useRuntimeFlags } from "@/lib/use-runtime-flags";
import { usePreferences } from "./preferences-provider";

/** With `?debug=1` the payload is also shown as text, to copy without a camera. */
function DebugPayloadText({ value }: { value: string }) {
  const { debug } = useRuntimeFlags();
  return debug ? (
    <pre
      data-testid="qr-payload"
      className="whitespace-pre-wrap break-all rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-xs text-white/75"
    >
      {value}
    </pre>
  ) : null;
}

interface PayloadQrProps {
  value: string;
  /** Accessible name of the code, e.g. "Voucher for Tacos Lupita". */
  label: string;
}

export function PayloadQr({ value, label }: PayloadQrProps) {
  const { prefs } = usePreferences();
  const boosted = prefs.qrSunlightBoost;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Always black on white, so it scans in dark mode too. */}
      <div
        className={`rounded-2xl bg-white shadow-[0_12px_36px_rgba(0,0,0,0.45)] transition-all ${
          boosted
            ? "border-4 border-[#14F195] p-6 ring-4 ring-white/80"
            : "border border-white/15 p-4"
        }`}
      >
        <QRCodeSVG
          value={value}
          title={label}
          size={320}
          level={boosted ? "H" : "M"}
          marginSize={boosted ? 4 : 2}
          className="h-auto w-full"
        />
      </div>
      <Suspense fallback={null}>
        <DebugPayloadText value={value} />
      </Suspense>
    </div>
  );
}

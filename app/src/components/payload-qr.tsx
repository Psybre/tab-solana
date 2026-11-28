"use client";

import { QRCodeSVG } from "qrcode.react";
import { Suspense } from "react";
import { useRuntimeFlags } from "@/lib/use-runtime-flags";

/** With `?debug=1` the payload is also shown as text, to copy without a camera. */
function DebugPayloadText({ value }: { value: string }) {
  const { debug } = useRuntimeFlags();
  return debug ? (
    <pre
      data-testid="qr-payload"
      className="whitespace-pre-wrap break-all rounded bg-foreground/5 p-3 font-mono text-xs"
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
  return (
    <div className="flex flex-col gap-2">
      {/* Always black on white, so it scans in dark mode too. */}
      <div className="rounded-xl bg-white p-3">
        <QRCodeSVG
          value={value}
          title={label}
          size={320}
          level="M"
          marginSize={2}
          className="h-auto w-full"
        />
      </div>
      <Suspense fallback={null}>
        <DebugPayloadText value={value} />
      </Suspense>
    </div>
  );
}

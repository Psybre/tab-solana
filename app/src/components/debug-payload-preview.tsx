"use client";

import { useState } from "react";
import { DebugPayloadBox } from "./debug-payload-box";

/** Echoes pasted payloads until a view has real scan handling. */
export function DebugPayloadPreview() {
  const [lastPayload, setLastPayload] = useState<string | null>(null);

  return (
    <>
      <DebugPayloadBox onSubmit={setLastPayload} />
      {lastPayload && (
        <section aria-live="polite" className="flex flex-col gap-1">
          <h2 className="text-sm font-medium">Last payload received</h2>
          <pre className="whitespace-pre-wrap break-all rounded bg-foreground/5 p-3 font-mono text-sm">
            {lastPayload}
          </pre>
        </section>
      )}
    </>
  );
}

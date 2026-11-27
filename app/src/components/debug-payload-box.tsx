"use client";

import { Suspense, useId, useState, type FormEvent } from "react";
import { useRuntimeFlags } from "@/lib/use-runtime-flags";
import { Button } from "./button";

interface DebugPayloadBoxProps {
  onSubmit: (payload: string) => void;
}

function PayloadForm({ onSubmit }: DebugPayloadBoxProps) {
  const { debug } = useRuntimeFlags();
  const [draft, setDraft] = useState("");
  const inputId = useId();

  if (!debug) {
    return null;
  }

  const payload = draft.trim();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSubmit(payload);
    setDraft("");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-2 rounded-lg border border-dashed border-foreground/40 p-4"
    >
      <label htmlFor={inputId} className="text-sm font-medium">
        Debug: paste a QR payload
      </label>
      <textarea
        id={inputId}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        rows={4}
        spellCheck={false}
        autoCapitalize="off"
        // 16px text stops iOS Safari from zooming in on focus.
        className="rounded border border-foreground/20 bg-transparent p-2 font-mono text-base"
      />
      <Button type="submit" disabled={!payload}>
        Submit payload
      </Button>
    </form>
  );
}

/**
 * Camera-free stand-in for the QR scanner, shown only with `?debug=1`.
 * `onSubmit` receives the same raw string a scanner would decode.
 */
export function DebugPayloadBox(props: DebugPayloadBoxProps) {
  return (
    <Suspense fallback={null}>
      <PayloadForm {...props} />
    </Suspense>
  );
}

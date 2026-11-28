"use client";

import { useState } from "react";
import { formatDateTime } from "@/lib/format-date";
import type { TabSnapshot } from "@/lib/stall/stall-store";
import { formatUsdc, parseUsdc } from "@/lib/usdc";
import { AmountField } from "../amount-field";
import { Button } from "../button";
import { Notice } from "../notice";
import { OfflineReloadStatus } from "./offline-reload-status";

interface OfflineSetupProps {
  snapshot: TabSnapshot | null;
  offlineCap: bigint;
  isOffline: boolean;
  isUpdating: boolean;
  isBusy: boolean;
  onUpdate: () => void;
  onCapChange: (cap: bigint) => void;
}

/** What the stall should check before losing the connection. */
export function OfflineSetup({
  snapshot,
  offlineCap,
  isOffline,
  isUpdating,
  isBusy,
  onUpdate,
  onCapChange,
}: OfflineSetupProps) {
  const [capText, setCapText] = useState(() => formatUsdc(offlineCap));

  function commitCap() {
    const cap = parseUsdc(capText);
    if (cap === null) {
      setCapText(formatUsdc(offlineCap));
    } else {
      onCapChange(cap);
    }
  }

  return (
    <section className="glass-panel flex flex-col gap-3 rounded-2xl p-5">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-white/75">
        Offline setup
      </h2>
      <OfflineReloadStatus isOffline={isOffline} />
      {snapshot ? (
        <p data-testid="saved-tabs" className="text-sm">
          {snapshot.tabs.size} open tabs saved, updated{" "}
          {formatDateTime(snapshot.fetchedAt)}.
        </p>
      ) : (
        <Notice tone="warning">
          No open tabs saved yet. Update them while online, or no payment can be
          verified offline.
        </Notice>
      )}
      <Button
        variant="secondary"
        onClick={onUpdate}
        disabled={isOffline || isBusy}
      >
        {isUpdating ? "Updating…" : "Update open tabs"}
      </Button>
      <AmountField
        label="Offline limit per customer (USDC not yet claimed)"
        value={capText}
        onChange={(event) => setCapText(event.target.value)}
        onBlur={commitCap}
      />
    </section>
  );
}

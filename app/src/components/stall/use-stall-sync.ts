"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { ClaimTarget } from "@/lib/program/claim-vouchers";
import type { TabProgram } from "@/lib/program/tab-program";
import type { KeyValueStore } from "@/lib/json-store";
import type { SendTransaction } from "@/lib/send-instructions";
import { claimPendingVouchers, type ClaimReport } from "@/lib/stall/claim";
import { updateSnapshot } from "@/lib/stall/preload";
import {
  loadSnapshot,
  loadVoucherBook,
  type StallScope,
} from "@/lib/stall/stall-store";
import { pendingVouchers } from "@/lib/stall/vouchers";

interface StallSyncParams {
  program: TabProgram;
  sendTransaction: SendTransaction;
  store: KeyValueStore;
  scope: StallScope;
  target: ClaimTarget;
  isOffline: boolean;
}

export type SyncActivity = "idle" | "updating" | "claiming";

/**
 * Everything the stall does with a connection: keep the open tabs fresh and
 * claim. Regaining the connection with unclaimed vouchers starts a claim.
 */
export function useStallSync({
  program,
  sendTransaction,
  store,
  scope,
  target,
  isOffline,
}: StallSyncParams) {
  const readSaved = () => {
    const snapshot = loadSnapshot(store, scope);
    return {
      snapshot,
      pending: pendingVouchers(loadVoucherBook(store, scope), snapshot),
    };
  };
  const [saved, setSaved] = useState(readSaved);
  const [activity, setActivity] = useState<SyncActivity>("idle");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ClaimReport | null>(null);
  // State updates are not immediate: this stops two runs from overlapping.
  const running = useRef(false);

  const reloadSaved = () => setSaved(readSaved());

  async function run(kind: SyncActivity, task: () => Promise<void>) {
    if (running.current) {
      return;
    }
    running.current = true;
    setActivity(kind);
    setError(null);
    try {
      await task();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      running.current = false;
      setActivity("idle");
      reloadSaved();
    }
  }

  const update = () =>
    run("updating", async () => {
      await updateSnapshot(program, store, scope);
    });

  const claim = () =>
    run("claiming", async () => {
      setReport(null);
      setReport(
        await claimPendingVouchers({
          program,
          sendTransaction,
          store,
          scope,
          target,
        }),
      );
    });

  const wasOffline = useRef<boolean | null>(null);
  const handleConnectivity = useEffectEvent((offline: boolean) => {
    const previous = wasOffline.current;
    wasOffline.current = offline;
    if (offline || previous === false) {
      return;
    }
    const reconnected = previous === true;
    if (reconnected && readSaved().pending.length > 0) {
      void claim();
    } else {
      void update();
    }
  });

  useEffect(() => handleConnectivity(isOffline), [isOffline]);

  return { ...saved, activity, error, report, reloadSaved, update, claim };
}

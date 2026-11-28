"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createExclusiveRunner } from "@/lib/exclusive-runner";
import type { KeyValueStore } from "@/lib/json-store";
import { hasSettled } from "@/lib/program/accounts";
import type { ClaimTarget } from "@/lib/program/claim-vouchers";
import type { TabProgram } from "@/lib/program/tab-program";
import type { SendTransaction } from "@/lib/send-instructions";
import {
  claimPendingVouchers,
  mergeReports,
  type ClaimReport,
} from "@/lib/stall/claim";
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
      /** Past `settle_ts` nothing can be claimed any more. */
      isClosed: hasSettled(target.event.settleTs),
    };
  };
  const [saved, setSaved] = useState(readSaved);
  const [activity, setActivity] = useState<SyncActivity>("idle");
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<ClaimReport | null>(null);
  // Updates and claims never overlap.
  const [runner] = useState(createExclusiveRunner);

  const reloadSaved = () => setSaved(readSaved());

  const task = (kind: SyncActivity, work: () => Promise<void>) => async () => {
    setActivity(kind);
    setError(null);
    try {
      await work();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setActivity("idle");
      reloadSaved();
    }
  };

  const update = () =>
    runner.run(
      task("updating", async () => {
        await updateSnapshot(program, store, scope);
      }),
    );

  const claim = () =>
    runner.run(
      task("claiming", async () => {
        const next = await claimPendingVouchers({
          program,
          sendTransaction,
          store,
          scope,
          target,
        });
        setReport((previous) => mergeReports(previous, next));
        setError(next.failure);
      }),
      // The automatic claim must not be lost because an update is running.
      { whenBusy: "queue" },
    );

  const wasOffline = useRef<boolean | null>(null);
  const handleConnectivity = useEffectEvent((offline: boolean) => {
    const previous = wasOffline.current;
    wasOffline.current = offline;
    if (offline) {
      runner.cancelQueued();
      return;
    }
    if (previous === false) {
      return;
    }
    const reconnected = previous === true;
    const { pending, isClosed } = readSaved();
    if (reconnected && pending.length > 0 && !isClosed) {
      void claim();
    } else {
      void update();
    }
  });

  useEffect(() => handleConnectivity(isOffline), [isOffline]);

  return { ...saved, activity, error, report, reloadSaved, update, claim };
}

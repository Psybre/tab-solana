"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import { useState } from "react";
import type { KeyValueStore } from "@/lib/json-store";
import type { ClaimTarget } from "@/lib/program/claim-vouchers";
import type { TabProgram } from "@/lib/program/tab-program";
import {
  loadOfflineCap,
  saveOfflineCap,
  type StallScope,
} from "@/lib/stall/stall-store";
import { acceptVoucher } from "@/lib/stall/vouchers";
import { useIsOffline } from "@/lib/use-is-offline";
import { Notice } from "../notice";
import { ClaimPanel } from "./claim-panel";
import { OfflineSetup } from "./offline-setup";
import { OrderPanel } from "./order-panel";
import { useStallSync } from "./use-stall-sync";

interface StallCounterProps {
  program: TabProgram;
  store: KeyValueStore;
  scope: StallScope;
  target: ClaimTarget;
}

export function StallCounter({
  program,
  store,
  scope,
  target,
}: StallCounterProps) {
  const { sendTransaction } = useWallet();
  const isOffline = useIsOffline();
  const [offlineCap, setOfflineCap] = useState(() =>
    loadOfflineCap(store, scope),
  );
  const sync = useStallSync({
    program,
    sendTransaction,
    store,
    scope,
    target,
    isOffline,
  });
  const isBusy = sync.activity !== "idle";

  return (
    <>
      <p className="text-lg font-semibold">{target.stall.name}</p>

      <OrderPanel
        createOrder={(amount) => ({
          event: scope.event,
          stall: scope.stall,
          stallName: target.stall.name,
          amount,
        })}
        onVoucher={(payload, orderAmount) => {
          const acceptance = acceptVoucher(store, scope, payload, {
            orderAmount,
            offlineCap,
            settleTs: target.event.settleTs,
            now: Math.floor(Date.now() / 1000),
          });
          sync.reloadSaved();
          return acceptance;
        }}
      />

      {sync.error && <Notice tone="error">{sync.error}</Notice>}

      <ClaimPanel
        pending={sync.pending}
        feeBps={target.event.feeBps}
        isClosed={sync.isClosed}
        isOffline={isOffline}
        isClaiming={sync.activity === "claiming"}
        isBusy={isBusy}
        report={sync.report}
        onClaim={sync.claim}
      />

      <OfflineSetup
        snapshot={sync.snapshot}
        offlineCap={offlineCap}
        isOffline={isOffline}
        isUpdating={sync.activity === "updating"}
        isBusy={isBusy}
        onUpdate={sync.update}
        onCapChange={(cap) => {
          saveOfflineCap(store, scope, cap);
          setOfflineCap(cap);
        }}
      />
    </>
  );
}

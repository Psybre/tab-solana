"use client";

import { findStallPda } from "@tab/sdk";
import type { PublicKey } from "@solana/web3.js";
import { useCallback, useMemo } from "react";
import { PROGRAM_ID } from "@/lib/config";
import { loadStall } from "@/lib/stall/load-stall";
import type { StallScope } from "@/lib/stall/stall-store";
import { useResource } from "@/lib/use-resource";
import { useTabProgram } from "@/lib/use-tab-program";
import { ResourceView } from "../resource-view";
import { WalletGate } from "../wallet-gate";
import { StallCounter } from "./stall-counter";

interface ConnectedStallProps {
  eventAddress: PublicKey;
  wallet: PublicKey;
}

function ConnectedStall({ eventAddress, wallet }: ConnectedStallProps) {
  const { program, reader } = useTabProgram();
  const scope = useMemo<StallScope>(
    () => ({
      program: PROGRAM_ID,
      event: eventAddress,
      stall: findStallPda(PROGRAM_ID, eventAddress, wallet)[0],
    }),
    [eventAddress, wallet],
  );
  const load = useCallback(
    () => loadStall(program, reader, scope),
    [program, reader, scope],
  );
  const [stall, reload] = useResource(load);

  return (
    <ResourceView
      resource={stall}
      loadingMessage="Loading your stall…"
      onRetry={reload}
    >
      {(target) => (
        <StallCounter
          program={program}
          store={reader.store}
          scope={scope}
          target={target}
        />
      )}
    </ResourceView>
  );
}

export function StallApp() {
  return (
    <WalletGate connectMessage="Connect the stall's wallet to take payments.">
      {(eventAddress, wallet) => (
        <ConnectedStall eventAddress={eventAddress} wallet={wallet} />
      )}
    </WalletGate>
  );
}

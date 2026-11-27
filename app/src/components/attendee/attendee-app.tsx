"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { Suspense, useCallback, useMemo } from "react";
import { loadAttendeeTab } from "@/lib/attendee/attendee-tab";
import type { TabScope } from "@/lib/attendee/attendee-store";
import { depositIntoNewTab } from "@/lib/attendee/deposit";
import { EVENT_ADDRESS, PROGRAM_ID } from "@/lib/config";
import { useIsOffline } from "@/lib/use-is-offline";
import { useResource } from "@/lib/use-resource";
import { useTabProgram } from "@/lib/use-tab-program";
import { Button } from "../button";
import { Notice } from "../notice";
import { DepositForm } from "./deposit-form";
import { TabView } from "./tab-view";

interface ConnectedAttendeeProps {
  eventAddress: PublicKey;
  owner: PublicKey;
}

function ConnectedAttendee({ eventAddress, owner }: ConnectedAttendeeProps) {
  const { sendTransaction } = useWallet();
  const { program, reader } = useTabProgram();
  const isOffline = useIsOffline();
  const scope = useMemo<TabScope>(
    () => ({ program: PROGRAM_ID, event: eventAddress, owner }),
    [eventAddress, owner],
  );
  const load = useCallback(
    () => loadAttendeeTab(program, reader, scope),
    [program, reader, scope],
  );
  const [attendee, reload] = useResource(load, isOffline);

  if (attendee.status === "loading") {
    return <Notice>Loading your tab…</Notice>;
  }
  if (attendee.status === "error") {
    return (
      <>
        <Notice tone="error">{attendee.error.message}</Notice>
        <Button onClick={reload}>Try again</Button>
      </>
    );
  }

  const { event, tab, canSign, isClosed } = attendee.data;
  if (tab) {
    return (
      <TabView
        program={program}
        reader={reader}
        scope={scope}
        event={event}
        tab={tab}
        canSign={canSign}
        isClosed={isClosed}
        onRefresh={reload}
      />
    );
  }
  if (isClosed) {
    return <Notice>This event has closed: new tabs cannot be opened.</Notice>;
  }
  if (isOffline) {
    return <Notice tone="warning">Connect to the internet to deposit.</Notice>;
  }
  return (
    <DepositForm
      settleTs={event.settleTs}
      onDeposit={async (amount) => {
        try {
          await depositIntoNewTab({
            program,
            reader,
            sendTransaction,
            scope,
            event,
            amount,
          });
        } finally {
          // Even after an error: the chain says whether the tab exists.
          reload();
        }
      }}
    />
  );
}

function AttendeeGate() {
  const { publicKey } = useWallet();

  if (!EVENT_ADDRESS) {
    return (
      <Notice tone="warning">
        No event is configured. Set NEXT_PUBLIC_EVENT and rebuild the app.
      </Notice>
    );
  }
  if (!publicKey) {
    return <Notice>Connect your wallet to open your tab.</Notice>;
  }
  return (
    <ConnectedAttendee
      key={publicKey.toBase58()}
      eventAddress={EVENT_ADDRESS}
      owner={publicKey}
    />
  );
}

export function AttendeeApp() {
  return (
    <Suspense fallback={null}>
      <AttendeeGate />
    </Suspense>
  );
}

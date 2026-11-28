"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { useCallback, useMemo } from "react";
import {
  loadAttendeeTab,
  type AttendeeTab,
} from "@/lib/attendee/attendee-tab";
import type { TabScope } from "@/lib/attendee/attendee-store";
import { depositIntoNewTab } from "@/lib/attendee/deposit";
import { PROGRAM_ID } from "@/lib/config";
import { useIsOffline } from "@/lib/use-is-offline";
import { useResource } from "@/lib/use-resource";
import { useTabProgram } from "@/lib/use-tab-program";
import { Notice } from "../notice";
import { ResourceView } from "../resource-view";
import { WalletGate } from "../wallet-gate";
import { DepositForm } from "./deposit-form";
import { FaucetButton } from "./faucet-button";
import { TabView } from "./tab-view";

interface ConnectedAttendeeProps {
  eventAddress: PublicKey;
  owner: PublicKey;
}

function ConnectedAttendee({ eventAddress, owner }: ConnectedAttendeeProps) {
  const { sendTransaction, signTransaction } = useWallet();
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

  function renderTab({ event, tab, canSign, isClosed }: AttendeeTab) {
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
      return (
        <Notice tone="warning">Connect to the internet to deposit.</Notice>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        <DepositForm
          settleTs={event.settleTs}
          onDeposit={async (amount) => {
            try {
              await depositIntoNewTab({
                program,
                reader,
                sendTransaction,
                signTransaction,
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
        {/* Devnet demo: test USDC to deposit with. */}
        <FaucetButton wallet={owner} />
      </div>
    );
  }

  return (
    <ResourceView
      resource={attendee}
      loadingMessage="Loading your tab…"
      onRetry={reload}
    >
      {renderTab}
    </ResourceView>
  );
}

export function AttendeeApp() {
  return (
    <WalletGate connectMessage="Connect your wallet to open your tab.">
      {(eventAddress, owner) => (
        <ConnectedAttendee eventAddress={eventAddress} owner={owner} />
      )}
    </WalletGate>
  );
}

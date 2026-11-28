"use client";

import { useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { Suspense, type ReactNode } from "react";
import { EVENT_ADDRESS } from "@/lib/config";
import { Notice } from "./notice";

interface WalletGateProps {
  /** Shown until a wallet is connected. */
  connectMessage: string;
  /** Remounted whenever the connected wallet changes. */
  children: (eventAddress: PublicKey, wallet: PublicKey) => ReactNode;
}

function Gate({ connectMessage, children }: WalletGateProps) {
  const { publicKey } = useWallet();

  if (!EVENT_ADDRESS) {
    return (
      <Notice tone="warning">
        No event is configured. Set NEXT_PUBLIC_EVENT and rebuild the app.
      </Notice>
    );
  }
  if (!publicKey) {
    return <Notice>{connectMessage}</Notice>;
  }
  return (
    <div key={publicKey.toBase58()} className="contents">
      {children(EVENT_ADDRESS, publicKey)}
    </div>
  );
}

/** Renders a view once there is both a configured event and a wallet. */
export function WalletGate(props: WalletGateProps) {
  return (
    <Suspense fallback={null}>
      <Gate {...props} />
    </Suspense>
  );
}

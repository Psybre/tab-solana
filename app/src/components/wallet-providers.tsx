"use client";

import { PhantomWalletAdapter } from "@solana/wallet-adapter-phantom";
import {
  ConnectionProvider,
  WalletProvider,
} from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import type { ConnectionConfig } from "@solana/web3.js";
import { useMemo, type ReactNode } from "react";
import { RPC_URL } from "@/lib/config";
import { isOfflineNow } from "@/lib/connectivity";
import { createOfflineGuardedFetch } from "@/lib/offline-fetch";

const CONNECTION_CONFIG: ConnectionConfig = {
  commitment: "confirmed",
  fetch: createOfflineGuardedFetch(isOfflineNow),
};

export function WalletProviders({ children }: { children: ReactNode }) {
  // Wallets that implement the Wallet Standard are detected automatically.
  // The explicit Phantom adapter adds one case they miss: in iOS browsers,
  // connecting opens this page inside the Phantom app.
  const wallets = useMemo(() => [new PhantomWalletAdapter()], []);

  return (
    <ConnectionProvider endpoint={RPC_URL} config={CONNECTION_CONFIG}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}

"use client";

import dynamic from "next/dynamic";

function ButtonPlaceholder() {
  return <div aria-hidden className="h-12 w-40 rounded bg-foreground/10" />;
}

// The button depends on wallet state stored in the browser, so rendering it on
// the server would cause a hydration mismatch.
export const ConnectWalletButton = dynamic(
  async () =>
    (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false, loading: ButtonPlaceholder },
);

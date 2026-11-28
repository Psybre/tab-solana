"use client";

import dynamic from "next/dynamic";

function ButtonPlaceholder() {
  return (
    <div
      aria-hidden
      className="h-[38px] w-36 rounded-full border border-white/10 bg-white/[0.06]"
    />
  );
}

// The button depends on wallet state stored in the browser, so rendering it on
// the server would cause a hydration mismatch.
export const ConnectWalletButton = dynamic(
  async () =>
    (await import("@solana/wallet-adapter-react-ui")).WalletMultiButton,
  { ssr: false, loading: ButtonPlaceholder },
);

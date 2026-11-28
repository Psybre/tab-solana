"use client";

import type { PublicKey } from "@solana/web3.js";
import { useState } from "react";
import { requestTestUsdc } from "@/lib/sponsor";
import { formatUsdc } from "@/lib/usdc";
import { Button } from "../button";
import { Notice } from "../notice";

interface FaucetButtonProps {
  wallet: PublicKey;
}

/** Devnet only: asks api/faucet for test USDC for the connected wallet. */
export function FaucetButton({ wallet }: FaucetButtonProps) {
  const [isRequesting, setIsRequesting] = useState(false);
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);

  async function handleClick() {
    setIsRequesting(true);
    setMessage(null);
    try {
      const { amount } = await requestTestUsdc(wallet);
      setMessage({ tone: "info", text: `Added ${formatUsdc(amount)} test USDC to your wallet.` });
    } catch (cause) {
      setMessage({ tone: "error", text: (cause as Error).message });
    } finally {
      setIsRequesting(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button variant="secondary" onClick={handleClick} disabled={isRequesting}>
        {isRequesting ? "Getting test USDC…" : "Get test USDC"}
      </Button>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  );
}

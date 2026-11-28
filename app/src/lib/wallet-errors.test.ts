import { WalletSendTransactionError } from "@solana/wallet-adapter-base";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { isWalletRejection } from "./wallet-errors";

describe("isWalletRejection", () => {
  it("recognises how wallets say the person refused", () => {
    const refusals = [
      new WalletSendTransactionError("User rejected the request."),
      new WalletSendTransactionError("Unexpected error", { code: 4001 }),
      new Error("User declined the transaction"),
      new Error("Transaction cancelled: user cancelled"),
    ];
    for (const error of refusals) {
      assert.equal(isWalletRejection(error), true, error.message);
    }
  });

  it("does not mistake other failures for a refusal", () => {
    const failures = [
      new Error("Transaction too large: 1250 > 1232"),
      new Error("Blockhash not found"),
      new Error("The RPC node rejected the transaction"),
      new WalletSendTransactionError("Unexpected error"),
    ];
    for (const error of failures) {
      assert.equal(isWalletRejection(error), false, error.message);
    }
  });
});

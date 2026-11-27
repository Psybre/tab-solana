import type { WalletContextState } from "@solana/wallet-adapter-react";
import {
  Transaction,
  type Connection,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { waitForConfirmation } from "./confirm-signature";
import { withTimeout } from "./with-timeout";

export type SendTransaction = WalletContextState["sendTransaction"];

/** Asks the wallet to sign and send, then waits until the cluster confirms. */
export async function sendInstructions(
  connection: Connection,
  sendTransaction: SendTransaction,
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
): Promise<string> {
  const latest = await withTimeout(connection.getLatestBlockhash());
  const transaction = new Transaction({ feePayer, ...latest }).add(
    ...instructions,
  );
  // No timeout here: the person may take their time approving in the wallet.
  const signature = await sendTransaction(transaction, connection);
  await waitForConfirmation(connection, signature, latest.lastValidBlockHeight);
  return signature;
}

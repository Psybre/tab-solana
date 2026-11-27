import type { WalletContextState } from "@solana/wallet-adapter-react";
import {
  Transaction,
  type Connection,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";

export type SendTransaction = WalletContextState["sendTransaction"];

/** Asks the wallet to sign and send, then waits until the cluster confirms. */
export async function sendInstructions(
  connection: Connection,
  sendTransaction: SendTransaction,
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
): Promise<string> {
  const latest = await connection.getLatestBlockhash();
  const transaction = new Transaction({ feePayer, ...latest }).add(
    ...instructions,
  );
  const signature = await sendTransaction(transaction, connection);
  const { value } = await connection.confirmTransaction({
    signature,
    ...latest,
  });
  if (value.err) {
    throw new Error(`The transaction failed: ${JSON.stringify(value.err)}`);
  }
  return signature;
}

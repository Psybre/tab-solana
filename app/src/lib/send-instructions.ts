import type { WalletContextState } from "@solana/wallet-adapter-react";
import {
  Transaction,
  TransactionMessage,
  VersionedTransaction,
  type AddressLookupTableAccount,
  type BlockhashWithExpiryBlockHeight,
  type Connection,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { waitForConfirmation } from "./confirm-signature";
import { withTimeout } from "./with-timeout";

export type SendTransaction = WalletContextState["sendTransaction"];

/** With lookup tables it is a v0 transaction; without, a legacy one. */
export function buildTransaction(
  feePayer: PublicKey,
  latest: BlockhashWithExpiryBlockHeight,
  instructions: TransactionInstruction[],
  lookupTables?: AddressLookupTableAccount[],
): Transaction | VersionedTransaction {
  if (!lookupTables) {
    return new Transaction({ feePayer, ...latest }).add(...instructions);
  }
  return new VersionedTransaction(
    new TransactionMessage({
      payerKey: feePayer,
      recentBlockhash: latest.blockhash,
      instructions,
    }).compileToV0Message(lookupTables),
  );
}

export interface SendOptions {
  lookupTables?: AddressLookupTableAccount[];
  /** Called once the transaction is on its way, before it is confirmed. */
  onSent?: () => void;
}

/** Asks the wallet to sign and send, then waits until the cluster confirms. */
export async function sendInstructions(
  connection: Connection,
  sendTransaction: SendTransaction,
  feePayer: PublicKey,
  instructions: TransactionInstruction[],
  { lookupTables, onSent }: SendOptions = {},
): Promise<string> {
  const latest = await withTimeout(connection.getLatestBlockhash());
  // No timeout here: the person may take their time approving in the wallet.
  const signature = await sendTransaction(
    buildTransaction(feePayer, latest, instructions, lookupTables),
    connection,
  );
  onSent?.();
  await waitForConfirmation(connection, signature, latest.lastValidBlockHeight);
  return signature;
}

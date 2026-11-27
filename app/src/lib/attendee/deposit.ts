import type { KeyValueStore } from "../json-store";
import type { EventAccount } from "../program/accounts";
import { buildOpenTabInstruction } from "../program/open-tab";
import type { TabProgram } from "../program/tab-program";
import { readTokenBalance } from "../program/token-balance";
import { sendInstructions, type SendTransaction } from "../send-instructions";
import { formatUsdc } from "../usdc";
import { getOrCreateSpendKey, type TabScope } from "./attendee-store";

export interface DepositParams {
  program: TabProgram;
  sendTransaction: SendTransaction;
  store: KeyValueStore;
  scope: TabScope;
  event: EventAccount;
  amount: bigint;
}

/** Opens the attendee's tab with `amount` test USDC. */
export async function depositIntoNewTab({
  program,
  sendTransaction,
  store,
  scope,
  event,
  amount,
}: DepositParams): Promise<string> {
  const { connection } = program.provider;
  const { owner } = scope;

  const balance = await readTokenBalance(connection, event.mint, owner);
  if (balance < amount) {
    throw new Error(
      `Your wallet has ${formatUsdc(balance)} test USDC, less than the deposit.`,
    );
  }

  // Saved before sending: if the transaction lands but this page never hears
  // back, the phone still holds the key the new tab expects.
  const spendKey = getOrCreateSpendKey(store, scope);
  const instruction = await buildOpenTabInstruction(program, {
    event,
    owner,
    spendKey: spendKey.publicKey,
    amount,
  });
  return sendInstructions(connection, sendTransaction, owner, [instruction]);
}

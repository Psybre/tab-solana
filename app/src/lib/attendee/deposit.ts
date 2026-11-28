import { findTabPda } from "@tab/sdk";
import { waitForAccount, type AccountReader } from "../program/account-reader";
import type { EventAccount } from "../program/accounts";
import { buildOpenTabInstruction } from "../program/open-tab";
import type { TabProgram } from "../program/tab-program";
import { readTokenBalance } from "../program/token-balance";
import { sendInstructions, type SendTransaction } from "../send-instructions";
import {
  fetchSponsorFeePayer,
  sendSponsored,
  type SignTransaction,
} from "../sponsor";
import { formatUsdc } from "../usdc";
import { withTimeout } from "../with-timeout";
import { getOrCreateSpendKey, type TabScope } from "./attendee-store";

export interface DepositParams {
  program: TabProgram;
  reader: AccountReader;
  sendTransaction: SendTransaction;
  /** When the wallet can sign without sending, the deposit goes through api/sponsor. */
  signTransaction?: SignTransaction;
  scope: TabScope;
  event: EventAccount;
  amount: bigint;
}

/** Opens the attendee's tab with `amount` test USDC. */
export async function depositIntoNewTab({
  program,
  reader,
  sendTransaction,
  signTransaction,
  scope,
  event,
  amount,
}: DepositParams): Promise<void> {
  const { connection } = program.provider;
  const { owner } = scope;

  const balance = await withTimeout(
    readTokenBalance(connection, event.mint, owner),
  );
  if (balance < amount) {
    throw new Error(
      `Your wallet has ${formatUsdc(balance)} test USDC, less than the deposit.`,
    );
  }

  // Saved before sending: if the transaction lands but this page never hears
  // back, the phone still holds the key the new tab expects.
  const spendKey = getOrCreateSpendKey(reader.store, scope);

  // With a sponsor, it pays the fee and the Tab rent: the attendee needs no SOL.
  // Without one (not configured on this deployment), the attendee pays as before.
  const sponsor = signTransaction ? await fetchSponsorFeePayer() : null;
  const instruction = await buildOpenTabInstruction(program, {
    event,
    owner,
    spendKey: spendKey.publicKey,
    amount,
    payer: sponsor ?? owner,
  });
  if (sponsor && signTransaction) {
    await sendSponsored(connection, signTransaction, sponsor, [instruction]);
  } else {
    await sendInstructions(connection, sendTransaction, owner, [instruction]);
  }

  // Paying offline needs the new tab to be saved on this phone.
  const [tab] = findTabPda(scope.program, scope.event, owner);
  await waitForAccount(reader, tab);
}

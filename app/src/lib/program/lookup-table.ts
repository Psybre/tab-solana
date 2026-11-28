/**
 * Keeps an address lookup table holding the accounts of a stall's claims, which
 * is what lets 4 vouchers fit in one v0 transaction (T07).
 */
import {
  AddressLookupTableProgram,
  type AddressLookupTableAccount,
  type Connection,
  type PublicKey,
  type TransactionInstruction,
} from "@solana/web3.js";
import { sendInstructions, type SendTransaction } from "../send-instructions";
import { withTimeout } from "../with-timeout";

export const MAX_TABLE_ADDRESSES = 256;
/** Keeps each extend transaction well under the size limit. */
const ADDRESSES_PER_TRANSACTION = 20;
const READY_ATTEMPTS = 40;
const READY_POLL_MS = 500;

export interface LookupTableParams {
  connection: Connection;
  sendTransaction: SendTransaction;
  /** Pays for the table and is allowed to extend it. */
  authority: PublicKey;
  /** The table created earlier, if any. */
  savedAddress: PublicKey | null;
  addresses: PublicKey[];
  /**
   * Called as soon as a new table's creation is sent, so that it is remembered
   * even if the confirmation is lost: its rent is already paid.
   */
  onCreated: (address: PublicKey) => void;
}

async function readTable(connection: Connection, address: PublicKey) {
  const { value } = await withTimeout(
    connection.getAddressLookupTable(address),
  );
  return value;
}

function missingFrom(
  table: AddressLookupTableAccount | null,
  addresses: PublicKey[],
): PublicKey[] {
  const present = new Set(table?.state.addresses.map((a) => a.toBase58()));
  return addresses.filter((address) => !present.has(address.toBase58()));
}

/** New addresses can be used from the slot after the one that added them. */
async function waitUntilUsable(
  connection: Connection,
  address: PublicKey,
  addresses: PublicKey[],
): Promise<AddressLookupTableAccount> {
  for (let attempt = 0; attempt < READY_ATTEMPTS; attempt++) {
    const table = await readTable(connection, address);
    if (
      table &&
      missingFrom(table, addresses).length === 0 &&
      (await withTimeout(connection.getSlot())) > table.state.lastExtendedSlot
    ) {
      return table;
    }
    await new Promise((resolve) => setTimeout(resolve, READY_POLL_MS));
  }
  throw new Error("The address lookup table is not ready yet.");
}

/** Returns a usable table with all `addresses`, asking to sign only if needed. */
export async function prepareLookupTable({
  connection,
  sendTransaction,
  authority,
  savedAddress,
  addresses,
  onCreated,
}: LookupTableParams): Promise<AddressLookupTableAccount> {
  const saved = savedAddress
    ? await readTable(connection, savedAddress)
    : null;
  let missing = missingFrom(saved, addresses);
  const reusable =
    saved !== null &&
    saved.state.addresses.length + missing.length <= MAX_TABLE_ADDRESSES;

  let address = reusable ? saved.key : null;
  let createInstruction: TransactionInstruction | null = null;
  if (!address) {
    const recentSlot = await withTimeout(connection.getSlot("finalized"));
    [createInstruction, address] = AddressLookupTableProgram.createLookupTable({
      authority,
      payer: authority,
      recentSlot,
    });
    missing = addresses;
  }

  const step = ADDRESSES_PER_TRANSACTION;
  for (let start = 0; start < missing.length; start += step) {
    const extend = AddressLookupTableProgram.extendLookupTable({
      lookupTable: address,
      authority,
      payer: authority,
      addresses: missing.slice(start, start + step),
    });
    const created = createInstruction ? address : null;
    await sendInstructions(
      connection,
      sendTransaction,
      authority,
      createInstruction ? [createInstruction, extend] : [extend],
      { onSent: created ? () => onCreated(created) : undefined },
    );
    createInstruction = null;
  }

  return waitUntilUsable(connection, address, addresses);
}

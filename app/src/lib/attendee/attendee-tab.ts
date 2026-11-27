/** Everything the attendee screen needs, readable online or from the cache. */
import { findTabPda } from "@tab/sdk";
import type { PublicKey } from "@solana/web3.js";
import { PayloadError, type OrderPayload } from "../qr-payloads";
import {
  AccountUnavailableError,
  readProgramAccount,
  type AccountReader,
} from "../program/account-reader";
import {
  decodeEvent,
  decodeStall,
  decodeTab,
  type EventAccount,
  type StallAccount,
  type TabAccount,
} from "../program/accounts";
import type { TabProgram } from "../program/tab-program";
import { loadLedger, loadSpendKey, type TabScope } from "./attendee-store";

export interface AttendeeTab {
  event: EventAccount;
  /** `null` until the attendee deposits. */
  tab: TabAccount | null;
  /** Whether this phone holds the key that can sign for `tab`. */
  canSign: boolean;
  /** Past `settle_ts`: no more deposits or payments. */
  isClosed: boolean;
}

export async function loadAttendeeTab(
  program: TabProgram,
  reader: AccountReader,
  scope: TabScope,
): Promise<AttendeeTab> {
  const eventData = await readProgramAccount(reader, scope.event);
  if (!eventData) {
    throw new Error("The configured event does not exist on this network.");
  }
  const [tabAddress] = findTabPda(scope.program, scope.event, scope.owner);
  const tabData = await readProgramAccount(reader, tabAddress);
  const tab = tabData ? decodeTab(program, tabAddress, tabData) : null;

  // Fails here, with a clear message, if the saved data is unreadable.
  loadLedger(reader.store, scope);
  const spendKey = loadSpendKey(reader.store, scope);

  const event = decodeEvent(program, scope.event, eventData);
  return {
    event,
    tab,
    canSign: Boolean(tab && spendKey?.publicKey.equals(tab.spendKey)),
    isClosed: Date.now() / 1000 >= event.settleTs,
  };
}

export interface ResolvedOrder {
  order: OrderPayload;
  /** `false` when the stall could not be checked against the chain. */
  verified: boolean;
}

/** `null` if the account is something else, such as the event itself. */
function tryDecodeStall(
  program: TabProgram,
  address: PublicKey,
  data: Buffer,
): StallAccount | null {
  try {
    return decodeStall(program, address, data);
  } catch {
    return null;
  }
}

/**
 * The stall name in a QR code is untrusted: replace it with the registered one
 * whenever the stall account can be read.
 */
export async function resolveOrderStall(
  program: TabProgram,
  reader: AccountReader,
  order: OrderPayload,
): Promise<ResolvedOrder> {
  let data: Buffer | null;
  try {
    data = await readProgramAccount(reader, order.stall);
  } catch (error) {
    if (error instanceof AccountUnavailableError) {
      return { order, verified: false };
    }
    throw error;
  }

  const stall = data ? tryDecodeStall(program, order.stall, data) : null;
  if (!stall?.active || !stall.event.equals(order.event)) {
    throw new PayloadError("This stall is not registered for this event.");
  }
  return { order: { ...order, stallName: stall.name }, verified: true };
}

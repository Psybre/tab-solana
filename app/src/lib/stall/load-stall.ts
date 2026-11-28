/** The stall's own accounts, readable online or from the cache. */
import {
  readProgramAccount,
  type AccountReader,
} from "../program/account-reader";
import { decodeEvent, decodeStall } from "../program/accounts";
import type { ClaimTarget } from "../program/claim-vouchers";
import type { TabProgram } from "../program/tab-program";
import {
  loadOfflineCap,
  loadSnapshot,
  loadVoucherBook,
  type StallScope,
} from "./stall-store";

export async function loadStall(
  program: TabProgram,
  reader: AccountReader,
  scope: StallScope,
): Promise<ClaimTarget> {
  const eventData = await readProgramAccount(reader, scope.event);
  if (!eventData) {
    throw new Error("The configured event does not exist on this network.");
  }
  const stallData = await readProgramAccount(reader, scope.stall);
  const stall = stallData
    ? decodeStall(program, scope.stall, stallData)
    : null;
  if (!stall?.active) {
    throw new Error(
      "This wallet is not a registered stall for this event. Connect the stall's wallet.",
    );
  }
  // Fails here, with a clear message, if the saved data is unreadable.
  loadSnapshot(reader.store, scope);
  loadVoucherBook(reader.store, scope);
  loadOfflineCap(reader.store, scope);

  return { event: decodeEvent(program, scope.event, eventData), stall };
}

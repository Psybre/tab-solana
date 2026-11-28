import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { ComputeBudgetProgram, PublicKey, type VersionedTransaction } from "@solana/web3.js";
import idl from "@tab/idl";
import { RequestError } from "../_shared/server-config";

// T22: the sponsor co-signs as fee payer ONLY when every instruction is one of:
//   - TAB `open_tab` or `refund` for the configured event
//   - Associated Token Account create / create-idempotent for the event's mint
//   - Compute Budget set-limit / set-price (price capped) / set-loaded-accounts-data-size
// and the sponsor key appears nowhere except as fee payer, `open_tab.payer`, `refund.caller`
// or the ATA `payer`. Everything else is rejected.

export const MAX_INSTRUCTIONS = 6;
/** Priority fee cap: at 200k CU this is at most 2,000 lamports. */
export const MAX_CU_PRICE_MICRO_LAMPORTS = 10_000n;
export const MAX_CU_LIMIT = 400_000;

const disc = (name: string) =>
  Buffer.from(idl.instructions.find((i: { name: string }) => i.name === name)!.discriminator);
const OPEN_TAB = disc("open_tab");
const REFUND = disc("refund");
// open_tab accounts: payer, owner, event, mint, vault, owner_token, tab, token_program, system_program
// open_tab data: discriminator (8) + amount u64 (8) + spend_key (32)
const OPEN_TAB_DATA_LEN = 8 + 8 + 32;
// refund accounts: caller, event, mint, vault, tab, owner_token, token_program
// ATA create accounts: payer, ata, owner, mint, system_program, token_program

export interface SponsorPolicy {
  sponsor: PublicKey;
  programId: PublicKey;
  event: PublicKey;
  mint: PublicKey;
}

export interface Validated {
  /** The attendee wallet of `open_tab`, or the tab of `refund`; used for rate limiting. */
  subject: string;
  kind: "open_tab" | "refund" | "ata";
}

const reject = (why: string): never => {
  throw new RequestError(403, `Sponsor refused: ${why}`);
};

export function validateSponsorTransaction(tx: VersionedTransaction, policy: SponsorPolicy): Validated {
  const msg = tx.message;
  const keys = msg.staticAccountKeys;
  if (msg.addressTableLookups.length > 0) reject("address lookup tables are not supported");
  if (keys.length === 0 || !keys[0]!.equals(policy.sponsor)) reject("fee payer must be the sponsor");

  const ixs = msg.compiledInstructions;
  if (ixs.length === 0 || ixs.length > MAX_INSTRUCTIONS) reject(`expected 1 to ${MAX_INSTRUCTIONS} instructions`);

  let result: Validated | null = null;
  const seenBudget = new Set<number>();

  ixs.forEach((ix, n) => {
    const programKey = keys[ix.programIdIndex];
    if (!programKey) reject(`instruction ${n} has an invalid program index`);
    const accounts = ix.accountKeyIndexes.map((i) => keys[i] ?? reject(`instruction ${n} has an invalid account index`));
    const data = Buffer.from(ix.data);
    // The sponsor may only appear at these account positions of this instruction.
    let sponsorSlots: number[] = [];

    if (programKey!.equals(ComputeBudgetProgram.programId)) {
      if (accounts.length !== 0) reject("compute budget instructions take no accounts");
      const kind = data[0];
      if (kind === undefined || seenBudget.has(kind)) reject("duplicate or empty compute budget instruction");
      seenBudget.add(kind!);
      if (kind === 2 && data.length === 5) {
        if (data.readUInt32LE(1) > MAX_CU_LIMIT) reject(`compute unit limit above ${MAX_CU_LIMIT}`);
      } else if (kind === 3 && data.length === 9) {
        if (data.readBigUInt64LE(1) > MAX_CU_PRICE_MICRO_LAMPORTS) reject("compute unit price too high");
      } else if (kind === 4 && data.length === 5) {
        // loaded accounts data size limit: harmless
      } else {
        reject("compute budget instruction not allowed");
      }
    } else if (programKey!.equals(ASSOCIATED_TOKEN_PROGRAM_ID)) {
      // Create (empty data or [0]) and CreateIdempotent ([1]). Never RecoverNested ([2]).
      const createKind = data.length === 0 || (data.length === 1 && (data[0] === 0 || data[0] === 1));
      if (!createKind) reject("only associated token account creation is allowed");
      if (accounts.length !== 6) reject("unexpected associated token account layout");
      if (!accounts[3]!.equals(policy.mint)) reject("token account must be for the event's test USDC mint");
      if (!accounts[5]!.equals(TOKEN_PROGRAM_ID)) reject("token account must use the SPL Token program");
      if (accounts[2]!.equals(policy.sponsor)) reject("cannot create a token account owned by the sponsor");
      sponsorSlots = [0];
      result ??= { subject: accounts[2]!.toBase58(), kind: "ata" };
    } else if (programKey!.equals(policy.programId)) {
      if (data.subarray(0, 8).equals(OPEN_TAB)) {
        if (data.length !== OPEN_TAB_DATA_LEN || accounts.length !== 9) reject("malformed open_tab");
        if (accounts[1]!.equals(policy.sponsor)) reject("the sponsor cannot be the tab owner");
        if (!accounts[2]!.equals(policy.event)) reject("open_tab must be for this event");
        if (!accounts[3]!.equals(policy.mint)) reject("open_tab must use the event's mint");
        if (result?.kind === "open_tab") reject("only one open_tab per transaction");
        sponsorSlots = [0];
        result = { subject: accounts[1]!.toBase58(), kind: "open_tab" };
      } else if (data.subarray(0, 8).equals(REFUND)) {
        if (data.length !== 8 || accounts.length !== 7) reject("malformed refund");
        if (!accounts[1]!.equals(policy.event)) reject("refund must be for this event");
        sponsorSlots = [0];
        if (result?.kind !== "open_tab") result = { subject: accounts[4]!.toBase58(), kind: "refund" };
      } else {
        reject("only the TAB instructions open_tab and refund are sponsored");
      }
    } else {
      reject(`program ${programKey!.toBase58()} is not allowed`);
    }

    accounts.forEach((key, pos) => {
      if (key.equals(policy.sponsor) && !sponsorSlots.includes(pos)) {
        reject(`instruction ${n} uses the sponsor account in a position that is not allowed`);
      }
    });
  });

  // Assigned inside the callback above, which TypeScript does not track.
  const found = result as Validated | null;
  if (!found || found.kind === "ata") reject("nothing to sponsor: include open_tab or refund");
  return found!;
}

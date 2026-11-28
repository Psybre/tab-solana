import { EventParser, type BN } from "@anchor-lang/core";
import { getAccount, TokenAccountNotFoundError } from "@solana/spl-token";
import { Connection, PublicKey } from "@solana/web3.js";
import { findStallClaimPda } from "@tab/sdk";
import { Buffer } from "buffer";
import {
  decodeStall,
  decodeStallClaim,
  decodeTab,
} from "../../lib/program/accounts";
import { createTabProgram, type TabProgram } from "../../lib/program/tab-program";
import { withTimeout } from "../../lib/with-timeout";
import { buildDashboardData } from "./ledger";
import type {
  DashboardData,
  EventSummary,
  RawClaimEntry,
  ShortfallRecord,
} from "./types";

const EVENT_FIELD_OFFSET = 8;
const ACCOUNTS_PER_BATCH = 100;
const SHORTFALL_TX_LIMIT = 30;
const RPC_TIMEOUT_MS = 15_000;

function chunk<T>(items: T[], size: number): T[][] {
  const result: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    result.push(items.slice(i, i + size));
  }
  return result;
}

function decodeEventSummary(
  program: TabProgram,
  address: PublicKey,
  data: Buffer,
): EventSummary {
  const raw = program.coder.accounts.decode("event", data);
  return {
    address: address.toBase58(),
    organizer: (raw.organizer as PublicKey).toBase58(),
    mint: (raw.mint as PublicKey).toBase58(),
    vault: (raw.vault as PublicKey).toBase58(),
    feeBps: Number(raw.feeBps),
    endTs: (raw.endTs as BN).toNumber(),
    settleTs: (raw.settleTs as BN).toNumber(),
  };
}

export function extractShortfallsFromLogs(
  program: TabProgram,
  logs: string[],
  signature: string,
  blockTime: number | null,
): ShortfallRecord[] {
  const parser = new EventParser(program.programId, program.coder);
  const records: ShortfallRecord[] = [];
  for (const event of parser.parseLogs(logs)) {
    if (event.name !== "shortfall") {
      continue;
    }
    const data = event.data as {
      tab: PublicKey;
      stall: PublicKey;
      missing: BN;
    };
    records.push({
      tab: data.tab.toBase58(),
      stall: data.stall.toBase58(),
      missing: BigInt(data.missing.toString()),
      signature,
      blockTime,
    });
  }
  return records;
}

async function readVaultBalance(
  connection: Connection,
  vault: PublicKey,
): Promise<bigint> {
  try {
    const account = await withTimeout(
      getAccount(connection, vault),
      RPC_TIMEOUT_MS,
    );
    return account.amount;
  } catch (error) {
    if (error instanceof TokenAccountNotFoundError) {
      return 0n;
    }
    throw error;
  }
}

async function fetchStallClaims(
  connection: Connection,
  programId: PublicKey,
  tabs: PublicKey[],
  stalls: PublicKey[],
): Promise<RawClaimEntry[]> {
  if (tabs.length === 0 || stalls.length === 0) {
    return [];
  }

  const pairs: { tab: PublicKey; stall: PublicKey; pda: PublicKey }[] = [];
  for (const tab of tabs) {
    for (const stall of stalls) {
      const [pda] = findStallClaimPda(programId, tab, stall);
      pairs.push({ tab, stall, pda });
    }
  }

  const infos = (
    await Promise.all(
      chunk(pairs, ACCOUNTS_PER_BATCH).map((batch) =>
        withTimeout(
          connection.getMultipleAccountsInfo(batch.map((p) => p.pda)),
          RPC_TIMEOUT_MS,
        ),
      ),
    )
  ).flat();

  const entries: RawClaimEntry[] = [];
  for (let i = 0; i < pairs.length; i++) {
    const info = infos[i];
    if (!info || !info.owner.equals(programId)) {
      continue;
    }
    entries.push({
      tab: pairs[i].tab,
      stall: pairs[i].stall,
      claimedCumulative: decodeStallClaim(Buffer.from(info.data)),
    });
  }
  return entries;
}

async function fetchRecentShortfalls(
  connection: Connection,
  program: TabProgram,
  eventAddress: PublicKey,
): Promise<{ shortfalls: ShortfallRecord[]; incomplete: boolean }> {
  try {
    const signatures = await withTimeout(
      connection.getSignaturesForAddress(eventAddress, {
        limit: SHORTFALL_TX_LIMIT,
      }),
      RPC_TIMEOUT_MS,
    );
    const confirmed = signatures.filter((entry) => entry.err === null);
    if (confirmed.length === 0) {
      return { shortfalls: [], incomplete: false };
    }

    const txs = await withTimeout(
      connection.getTransactions(
        confirmed.map((entry) => entry.signature),
        {
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0,
        },
      ),
      RPC_TIMEOUT_MS,
    );

    const shortfalls: ShortfallRecord[] = [];
    for (let i = 0; i < txs.length; i++) {
      const tx = txs[i];
      const logs = tx?.meta?.logMessages;
      if (!logs) {
        continue;
      }
      shortfalls.push(
        ...extractShortfallsFromLogs(
          program,
          logs,
          confirmed[i].signature,
          tx.blockTime ?? confirmed[i].blockTime ?? null,
        ),
      );
    }

    return {
      shortfalls,
      incomplete: signatures.length >= SHORTFALL_TX_LIMIT,
    };
  } catch {
    return { shortfalls: [], incomplete: true };
  }
}

export async function fetchDashboardData(
  connection: Connection,
  programId: PublicKey,
  eventAddress: PublicKey,
): Promise<DashboardData> {
  const program = createTabProgram(connection, programId);
  const eventFilter = {
    memcmp: {
      offset: EVENT_FIELD_OFFSET,
      bytes: eventAddress.toBase58(),
    },
  };

  const [eventInfo, rawStalls, rawTabs] = await Promise.all([
    withTimeout(connection.getAccountInfo(eventAddress), RPC_TIMEOUT_MS),
    withTimeout(
      connection.getProgramAccounts(programId, {
        filters: [
          { memcmp: program.coder.accounts.memcmp("stall") },
          eventFilter,
        ],
      }),
      RPC_TIMEOUT_MS,
    ),
    withTimeout(
      connection.getProgramAccounts(programId, {
        filters: [
          { memcmp: program.coder.accounts.memcmp("tab") },
          eventFilter,
        ],
      }),
      RPC_TIMEOUT_MS,
    ),
  ]);

  if (!eventInfo || !eventInfo.owner.equals(programId)) {
    throw new Error(
      `Event account ${eventAddress.toBase58()} was not found on this cluster.`,
    );
  }

  const event = decodeEventSummary(
    program,
    eventAddress,
    Buffer.from(eventInfo.data),
  );
  const stalls = rawStalls.map(({ pubkey, account }) =>
    decodeStall(program, pubkey, Buffer.from(account.data)),
  );
  const tabs = rawTabs.map(({ pubkey, account }) =>
    decodeTab(program, pubkey, Buffer.from(account.data)),
  );

  const [vaultBalance, claims, shortfallResult] = await Promise.all([
    readVaultBalance(connection, new PublicKey(event.vault)),
    fetchStallClaims(
      connection,
      programId,
      tabs.map((t) => t.address),
      stalls.map((s) => s.address),
    ),
    fetchRecentShortfalls(connection, program, eventAddress),
  ]);

  return buildDashboardData({
    event,
    vaultBalance,
    stalls,
    tabs,
    claims,
    shortfalls: shortfallResult.shortfalls,
    shortfallsIncomplete: shortfallResult.incomplete,
  });
}

import type { StallAccount, TabAccount } from "../../lib/program/accounts";
import type {
  DashboardData,
  DashboardTotals,
  EventSummary,
  RawClaimEntry,
  ShortfallRecord,
  StallSummary,
  TabSummary,
} from "./types";

const FEE_DENOMINATOR = 10_000n;

/** Matches the on-chain fee rounding: floor(pay * fee_bps / 10_000). */
export function computeFee(amount: bigint, feeBps: number): bigint {
  if (amount <= 0n || feeBps <= 0) {
    return 0n;
  }
  return (amount * BigInt(feeBps)) / FEE_DENOMINATOR;
}

export interface BuildDashboardInput {
  event: EventSummary;
  vaultBalance: bigint;
  stalls: StallAccount[];
  tabs: TabAccount[];
  claims: RawClaimEntry[];
  shortfalls: ShortfallRecord[];
  shortfallsIncomplete: boolean;
  fetchedAt?: number;
}

/**
 * Aggregates raw on-chain Event, Stall, Tab, StallClaim and Shortfall data
 * into the ledger view shown by the dashboard.
 */
export function buildDashboardData({
  event,
  vaultBalance,
  stalls,
  tabs,
  claims,
  shortfalls,
  shortfallsIncomplete,
  fetchedAt = Date.now(),
}: BuildDashboardInput): DashboardData {
  const shortfallByPair = new Map<string, bigint>();
  const shortfallByStall = new Map<string, bigint>();
  let totalShortfall = 0n;

  for (const record of shortfalls) {
    const pairKey = `${record.tab}:${record.stall}`;
    shortfallByPair.set(
      pairKey,
      (shortfallByPair.get(pairKey) ?? 0n) + record.missing,
    );
    shortfallByStall.set(
      record.stall,
      (shortfallByStall.get(record.stall) ?? 0n) + record.missing,
    );
    totalShortfall += record.missing;
  }

  const claimsByStall = new Map<
    string,
    { gross: bigint; fees: bigint; tabsServed: number }
  >();

  for (const entry of claims) {
    if (entry.claimedCumulative <= 0n) {
      continue;
    }
    const stallKey = entry.stall.toBase58();
    const pairKey = `${entry.tab.toBase58()}:${stallKey}`;
    const missing = shortfallByPair.get(pairKey) ?? 0n;
    // On a shortfall, claimed_cumulative advances to the full voucher amount,
    // while actual funds moved are `claimed_cumulative - missing`.
    const grossPaid =
      entry.claimedCumulative > missing
        ? entry.claimedCumulative - missing
        : 0n;
    const fee = computeFee(grossPaid, event.feeBps);

    const prev = claimsByStall.get(stallKey) ?? {
      gross: 0n,
      fees: 0n,
      tabsServed: 0,
    };
    claimsByStall.set(stallKey, {
      gross: prev.gross + grossPaid,
      fees: prev.fees + fee,
      tabsServed: prev.tabsServed + 1,
    });
  }

  const stallSummaries: StallSummary[] = stalls
    .map((stall) => {
      const address = stall.address.toBase58();
      const agg = claimsByStall.get(address) ?? {
        gross: 0n,
        fees: 0n,
        tabsServed: 0,
      };
      const shortfall = shortfallByStall.get(address) ?? 0n;
      return {
        address,
        wallet: stall.wallet.toBase58(),
        name: stall.name,
        active: stall.active,
        grossClaimed: agg.gross,
        feeAmount: agg.fees,
        netReceived: agg.gross - agg.fees,
        shortfall,
        tabsServed: agg.tabsServed,
      };
    })
    .sort((a, b) => {
      if (b.grossClaimed !== a.grossClaimed) {
        return b.grossClaimed > a.grossClaimed ? 1 : -1;
      }
      return a.name.localeCompare(b.name);
    });

  let deposited = 0n;
  let claimed = 0n;
  let remainingInVault = 0n;
  let refunded = 0n;

  const tabSummaries: TabSummary[] = tabs
    .map((tab) => {
      const leftover =
        tab.deposited > tab.claimedTotal
          ? tab.deposited - tab.claimedTotal
          : 0n;
      const tabRemaining = tab.refunded ? 0n : leftover;
      const tabRefunded = tab.refunded ? leftover : 0n;

      deposited += tab.deposited;
      claimed += tab.claimedTotal;
      remainingInVault += tabRemaining;
      refunded += tabRefunded;

      return {
        address: tab.address.toBase58(),
        owner: tab.owner.toBase58(),
        deposited: tab.deposited,
        claimedTotal: tab.claimedTotal,
        remaining: tabRemaining,
        refundedAmount: tabRefunded,
        refunded: tab.refunded,
      };
    })
    .sort((a, b) => {
      if (b.deposited !== a.deposited) {
        return b.deposited > a.deposited ? 1 : -1;
      }
      return a.owner.localeCompare(b.owner);
    });

  const fees = stallSummaries.reduce((sum, s) => sum + s.feeAmount, 0n);
  const stallNet = stallSummaries.reduce((sum, s) => sum + s.netReceived, 0n);

  const totals: DashboardTotals = {
    deposited,
    claimed,
    fees,
    stallNet,
    remainingInVault,
    refunded,
    shortfall: totalShortfall,
    vaultBalance,
    vaultMatchesLedger: vaultBalance === remainingInVault,
  };

  return {
    event,
    stalls: stallSummaries,
    tabs: tabSummaries,
    shortfalls: [...shortfalls].sort(
      (a, b) => (b.blockTime ?? 0) - (a.blockTime ?? 0),
    ),
    shortfallsIncomplete,
    totals,
    fetchedAt,
  };
}

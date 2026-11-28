import type { PublicKey } from "@solana/web3.js";

export interface EventSummary {
  address: string;
  organizer: string;
  mint: string;
  vault: string;
  feeBps: number;
  endTs: number;
  settleTs: number;
}

export interface ShortfallRecord {
  tab: string;
  stall: string;
  missing: bigint;
  signature: string;
  blockTime: number | null;
}

export interface StallSummary {
  address: string;
  wallet: string;
  name: string;
  active: boolean;
  /** Gross amount paid to this stall (before festival fee). */
  grossClaimed: bigint;
  /** Festival fee deducted from this stall's gross claimed sales. */
  feeAmount: bigint;
  /** Net amount received by the stall wallet. */
  netReceived: bigint;
  /** Unpaid voucher amount emitted as Shortfall for this stall. */
  shortfall: bigint;
  /** Number of distinct tabs that have claimed vouchers at this stall. */
  tabsServed: number;
}

export interface TabSummary {
  address: string;
  owner: string;
  deposited: bigint;
  claimedTotal: bigint;
  /** Balance still held in the event vault for this attendee. */
  remaining: bigint;
  /** Amount already returned to the attendee via refund. */
  refundedAmount: bigint;
  refunded: boolean;
}

export interface DashboardTotals {
  deposited: bigint;
  claimed: bigint;
  fees: bigint;
  stallNet: bigint;
  remainingInVault: bigint;
  refunded: bigint;
  shortfall: bigint;
  vaultBalance: bigint;
  vaultMatchesLedger: boolean;
}

export interface DashboardData {
  event: EventSummary;
  stalls: StallSummary[];
  tabs: TabSummary[];
  shortfalls: ShortfallRecord[];
  /** True when Shortfall log history could not be fetched (e.g. RPC rate limit). */
  shortfallsIncomplete: boolean;
  totals: DashboardTotals;
  fetchedAt: number;
}

export interface RawClaimEntry {
  tab: PublicKey;
  stall: PublicKey;
  claimedCumulative: bigint;
}

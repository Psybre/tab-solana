import { Keypair } from "@solana/web3.js";
import { describe, expect, it } from "vitest";
import { buildDashboardData, computeFee } from "./ledger";
import type { EventSummary } from "./types";

const BASE_EVENT: EventSummary = {
  address: Keypair.generate().publicKey.toBase58(),
  organizer: Keypair.generate().publicKey.toBase58(),
  mint: Keypair.generate().publicKey.toBase58(),
  vault: Keypair.generate().publicKey.toBase58(),
  feeBps: 500, // 5%
  endTs: 1_800_000_000,
  settleTs: 1_800_000_600,
};

const USDC = (n: number) => BigInt(Math.round(n * 1_000_000));

describe("computeFee", () => {
  it("rounds down like the on-chain program", () => {
    expect(computeFee(1_000_000n, 500)).toBe(50_000n);
    expect(computeFee(19n, 500)).toBe(0n); // 19 * 500 / 10000 = 0.95 -> 0
    expect(computeFee(20n, 500)).toBe(1n);
    expect(computeFee(0n, 500)).toBe(0n);
  });
});

describe("buildDashboardData", () => {
  it("aggregates sales, fees, tab balances and verifies vault invariant", () => {
    const eventPk = Keypair.generate().publicKey;
    const stallA = Keypair.generate().publicKey;
    const stallB = Keypair.generate().publicKey;
    const tab1 = Keypair.generate().publicKey;
    const tab2 = Keypair.generate().publicKey;

    const data = buildDashboardData({
      event: BASE_EVENT,
      vaultBalance: USDC(30), // tab1 has 30 remaining, tab2 was refunded
      stalls: [
        {
          address: stallA,
          event: eventPk,
          wallet: Keypair.generate().publicKey,
          name: "Tacos Lupita",
          active: true,
        },
        {
          address: stallB,
          event: eventPk,
          wallet: Keypair.generate().publicKey,
          name: "Bar Central",
          active: true,
        },
      ],
      tabs: [
        {
          address: tab1,
          event: eventPk,
          owner: Keypair.generate().publicKey,
          spendKey: Keypair.generate().publicKey,
          deposited: USDC(50),
          claimedTotal: USDC(20),
          refunded: false,
        },
        {
          address: tab2,
          event: eventPk,
          owner: Keypair.generate().publicKey,
          spendKey: Keypair.generate().publicKey,
          deposited: USDC(25),
          claimedTotal: USDC(10),
          refunded: true,
        },
      ],
      claims: [
        { tab: tab1, stall: stallA, claimedCumulative: USDC(12) },
        { tab: tab1, stall: stallB, claimedCumulative: USDC(8) },
        { tab: tab2, stall: stallA, claimedCumulative: USDC(10) },
      ],
      shortfalls: [],
      shortfallsIncomplete: false,
      fetchedAt: 1234,
    });

    expect(data.totals.deposited).toBe(USDC(75));
    expect(data.totals.claimed).toBe(USDC(30));
    expect(data.totals.remainingInVault).toBe(USDC(30));
    expect(data.totals.refunded).toBe(USDC(15));
    expect(data.totals.fees).toBe(USDC(1.5));
    expect(data.totals.stallNet).toBe(USDC(28.5));
    expect(data.totals.shortfall).toBe(0n);
    expect(data.totals.vaultMatchesLedger).toBe(true);

    // Sorted by grossClaimed descending
    expect(data.stalls[0].name).toBe("Tacos Lupita");
    expect(data.stalls[0].grossClaimed).toBe(USDC(22));
    expect(data.stalls[0].feeAmount).toBe(USDC(1.1));
    expect(data.stalls[0].netReceived).toBe(USDC(20.9));
    expect(data.stalls[0].tabsServed).toBe(2);

    expect(data.stalls[1].name).toBe("Bar Central");
    expect(data.stalls[1].grossClaimed).toBe(USDC(8));
    expect(data.stalls[1].tabsServed).toBe(1);
  });

  it("subtracts shortfall missing amounts from stall gross paid", () => {
    const eventPk = Keypair.generate().publicKey;
    const stallB = Keypair.generate().publicKey;
    const tab1 = Keypair.generate().publicKey;

    // Tab had 10 left; stall B presented voucher for 30 -> paid 10, shortfall 20.
    // On-chain StallClaim.claimed_cumulative jumped to 30.
    const data = buildDashboardData({
      event: BASE_EVENT,
      vaultBalance: 0n,
      stalls: [
        {
          address: stallB,
          event: eventPk,
          wallet: Keypair.generate().publicKey,
          name: "Bar Central",
          active: true,
        },
      ],
      tabs: [
        {
          address: tab1,
          event: eventPk,
          owner: Keypair.generate().publicKey,
          spendKey: Keypair.generate().publicKey,
          deposited: USDC(10),
          claimedTotal: USDC(10),
          refunded: false,
        },
      ],
      claims: [{ tab: tab1, stall: stallB, claimedCumulative: USDC(30) }],
      shortfalls: [
        {
          tab: tab1.toBase58(),
          stall: stallB.toBase58(),
          missing: USDC(20),
          signature: "sig-1",
          blockTime: 1000,
        },
      ],
      shortfallsIncomplete: false,
    });

    expect(data.stalls[0].grossClaimed).toBe(USDC(10));
    expect(data.stalls[0].feeAmount).toBe(USDC(0.5));
    expect(data.stalls[0].netReceived).toBe(USDC(9.5));
    expect(data.stalls[0].shortfall).toBe(USDC(20));
    expect(data.totals.shortfall).toBe(USDC(20));
    expect(data.totals.vaultMatchesLedger).toBe(true);
  });

  it("flags vault mismatch when on-chain vault balance differs from tab ledger", () => {
    const data = buildDashboardData({
      event: BASE_EVENT,
      vaultBalance: USDC(5),
      stalls: [],
      tabs: [],
      claims: [],
      shortfalls: [],
      shortfallsIncomplete: false,
    });

    expect(data.totals.remainingInVault).toBe(0n);
    expect(data.totals.vaultMatchesLedger).toBe(false);
  });
});

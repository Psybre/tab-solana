import { describe, expect, it } from "vitest";
import { buildLedgerCsv, buildLedgerJson } from "./export-ledger";
import type { DashboardData } from "./types";

const SAMPLE_DATA: DashboardData = {
  event: {
    address: "Event11111111111111111111111111111111111111",
    organizer: "Org1111111111111111111111111111111111111111",
    mint: "Mint111111111111111111111111111111111111111",
    vault: "Vault11111111111111111111111111111111111111",
    feeBps: 500,
    endTs: 1_764_380_000,
    settleTs: 1_764_390_000,
  },
  stalls: [
    {
      address: "Stall11111111111111111111111111111111111111",
      wallet: "Wallet1111111111111111111111111111111111111",
      name: 'Tacos "Lupita", Grill',
      active: true,
      grossClaimed: 10_000_000n,
      feeAmount: 500_000n,
      netReceived: 9_500_000n,
      shortfall: 0n,
      tabsServed: 2,
    },
  ],
  tabs: [
    {
      address: "Tab1111111111111111111111111111111111111111",
      owner: "Owner11111111111111111111111111111111111111",
      deposited: 25_000_000n,
      claimedTotal: 10_000_000n,
      remaining: 15_000_000n,
      refundedAmount: 0n,
      refunded: false,
    },
  ],
  shortfalls: [],
  shortfallsIncomplete: false,
  totals: {
    deposited: 25_000_000n,
    claimed: 10_000_000n,
    fees: 500_000n,
    stallNet: 9_500_000n,
    remainingInVault: 15_000_000n,
    refunded: 0n,
    shortfall: 0n,
    vaultBalance: 15_000_000n,
    vaultMatchesLedger: true,
  },
  fetchedAt: 1_764_370_000_000,
};

describe("export-ledger", () => {
  it("builds RFC-4180 CSV with escaped stall names and exact USDC figures", () => {
    const csv = buildLedgerCsv(SAMPLE_DATA);
    expect(csv).toContain("TOTALS,deposited_usdc,25,25000000");
    expect(csv).toContain("TOTALS,vault_matches_ledger,true,");
    expect(csv).toContain('"Tacos ""Lupita"", Grill"');
    expect(csv).toContain("Tab1111111111111111111111111111111111111111,Owner11111111111111111111111111111111111111,25,10,15,0,false");
  });

  it("builds valid JSON report without bigint serialization errors", () => {
    const raw = buildLedgerJson(SAMPLE_DATA);
    const parsed = JSON.parse(raw) as {
      totals: { depositedUsdc: string; vaultMatchesLedger: boolean };
      stalls: { name: string; netReceivedUsdc: string }[];
      tabs: { remainingUsdc: string }[];
    };
    expect(parsed.totals.depositedUsdc).toBe("25");
    expect(parsed.totals.vaultMatchesLedger).toBe(true);
    expect(parsed.stalls[0].netReceivedUsdc).toBe("9.50");
    expect(parsed.tabs[0].remainingUsdc).toBe("15");
  });
});

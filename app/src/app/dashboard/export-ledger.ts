import { formatUsdc } from "../../lib/usdc";
import type { DashboardData } from "./types";

function escapeCsvCell(value: string | number | boolean): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: (string | number | boolean)[]): string {
  return cells.map(escapeCsvCell).join(",");
}

export function buildLedgerCsv(data: DashboardData): string {
  const lines: string[] = [
    csvRow(["SECTION", "FIELD", "VALUE", "EXTRA"]),
    csvRow(["EVENT", "address", data.event.address, ""]),
    csvRow(["EVENT", "vault", data.event.vault, ""]),
    csvRow(["EVENT", "mint", data.event.mint, ""]),
    csvRow(["EVENT", "fee_bps", data.event.feeBps, `${data.event.feeBps / 100}%`]),
    csvRow(["EVENT", "fetched_at_iso", new Date(data.fetchedAt).toISOString(), ""]),
    csvRow(["TOTALS", "deposited_usdc", formatUsdc(data.totals.deposited), data.totals.deposited.toString()]),
    csvRow(["TOTALS", "claimed_usdc", formatUsdc(data.totals.claimed), data.totals.claimed.toString()]),
    csvRow(["TOTALS", "stall_net_usdc", formatUsdc(data.totals.stallNet), data.totals.stallNet.toString()]),
    csvRow(["TOTALS", "event_fees_usdc", formatUsdc(data.totals.fees), data.totals.fees.toString()]),
    csvRow(["TOTALS", "refunded_usdc", formatUsdc(data.totals.refunded), data.totals.refunded.toString()]),
    csvRow(["TOTALS", "remaining_in_vault_usdc", formatUsdc(data.totals.remainingInVault), data.totals.remainingInVault.toString()]),
    csvRow(["TOTALS", "vault_balance_usdc", formatUsdc(data.totals.vaultBalance), data.totals.vaultBalance.toString()]),
    csvRow(["TOTALS", "vault_matches_ledger", data.totals.vaultMatchesLedger, ""]),
    "",
    csvRow([
      "STALL_NAME",
      "STALL_ADDRESS",
      "WALLET",
      "ACTIVE",
      "GROSS_CLAIMED_USDC",
      "NET_RECEIVED_USDC",
      "FEE_USDC",
      "TABS_SERVED",
      "SHORTFALL_USDC",
    ]),
    ...data.stalls.map((stall) =>
      csvRow([
        stall.name,
        stall.address,
        stall.wallet,
        stall.active,
        formatUsdc(stall.grossClaimed),
        formatUsdc(stall.netReceived),
        formatUsdc(stall.feeAmount),
        stall.tabsServed,
        formatUsdc(stall.shortfall),
      ]),
    ),
    "",
    csvRow([
      "TAB_ADDRESS",
      "OWNER_WALLET",
      "DEPOSITED_USDC",
      "CLAIMED_USDC",
      "REMAINING_USDC",
      "REFUNDED_USDC",
      "REFUNDED",
    ]),
    ...data.tabs.map((tab) =>
      csvRow([
        tab.address,
        tab.owner,
        formatUsdc(tab.deposited),
        formatUsdc(tab.claimedTotal),
        formatUsdc(tab.remaining),
        formatUsdc(tab.refundedAmount),
        tab.refunded,
      ]),
    ),
  ];

  return `${lines.join("\n")}\n`;
}

export function buildLedgerJson(data: DashboardData): string {
  const payload = {
    exportedAt: new Date(data.fetchedAt).toISOString(),
    event: data.event,
    totals: {
      depositedUsdc: formatUsdc(data.totals.deposited),
      claimedUsdc: formatUsdc(data.totals.claimed),
      stallNetUsdc: formatUsdc(data.totals.stallNet),
      feesUsdc: formatUsdc(data.totals.fees),
      refundedUsdc: formatUsdc(data.totals.refunded),
      remainingInVaultUsdc: formatUsdc(data.totals.remainingInVault),
      vaultBalanceUsdc: formatUsdc(data.totals.vaultBalance),
      shortfallUsdc: formatUsdc(data.totals.shortfall),
      vaultMatchesLedger: data.totals.vaultMatchesLedger,
    },
    stalls: data.stalls.map((stall) => ({
      name: stall.name,
      address: stall.address,
      wallet: stall.wallet,
      active: stall.active,
      grossClaimedUsdc: formatUsdc(stall.grossClaimed),
      netReceivedUsdc: formatUsdc(stall.netReceived),
      feeUsdc: formatUsdc(stall.feeAmount),
      shortfallUsdc: formatUsdc(stall.shortfall),
      tabsServed: stall.tabsServed,
    })),
    tabs: data.tabs.map((tab) => ({
      address: tab.address,
      owner: tab.owner,
      depositedUsdc: formatUsdc(tab.deposited),
      claimedUsdc: formatUsdc(tab.claimedTotal),
      remainingUsdc: formatUsdc(tab.remaining),
      refundedUsdc: formatUsdc(tab.refundedAmount),
      refunded: tab.refunded,
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

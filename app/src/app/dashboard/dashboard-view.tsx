"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/notice";
import { EVENT_ADDRESS, PROGRAM_ID } from "@/lib/config";
import { formatDateTime } from "@/lib/format-date";
import { hasSettled } from "@/lib/program/accounts";
import { formatUsdc } from "@/lib/usdc";
import { useIsOffline } from "@/lib/use-is-offline";
import styles from "./dashboard.module.css";
import { fetchDashboardData } from "./fetch-dashboard";
import type { DashboardData, StallSummary } from "./types";

const EXPLORER_CLUSTER =
  process.env.NEXT_PUBLIC_CLUSTER || "devnet";

function explorerAddressUrl(address: string): string {
  return `https://explorer.solana.com/address/${address}?cluster=${EXPLORER_CLUSTER}`;
}

function explorerTxUrl(signature: string): string {
  return `https://explorer.solana.com/tx/${signature}?cluster=${EXPLORER_CLUSTER}`;
}

function shortAddress(address: string): string {
  if (address.length <= 10) {
    return address;
  }
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

function formatBps(feeBps: number): string {
  const pct = feeBps / 100;
  return Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(2)}%`;
}

function ratioPercent(part: bigint, total: bigint): number {
  if (total <= 0n || part <= 0n) {
    return 0;
  }
  const scaled = Number((part * 1000n) / total) / 10;
  return Math.min(100, Math.max(0, scaled));
}

function formatUpdatedTime(timestampMs: number): string {
  return new Date(timestampMs).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading dashboard">
      <div className="h-40 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-20 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
        <div className="h-20 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
        <div className="h-20 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
        <div className="h-20 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
      </div>
      <div className="h-32 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
    </div>
  );
}

function StallRow({
  stall,
  maxGross,
}: {
  stall: StallSummary;
  maxGross: bigint;
}) {
  const barWidth = maxGross > 0n ? ratioPercent(stall.grossClaimed, maxGross) : 0;

  return (
    <li className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium">{stall.name}</span>
          {!stall.active && (
            <span className="shrink-0 rounded bg-foreground/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-foreground/60">
              Inactive
            </span>
          )}
        </div>
        <div className="shrink-0 font-mono text-sm font-semibold tabular-nums">
          {formatUsdc(stall.grossClaimed)}{" "}
          <span className="text-xs font-normal text-foreground/55">USDC</span>
        </div>
      </div>

      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-foreground/10"
        aria-hidden="true"
      >
        <div
          className="h-full rounded-full bg-foreground transition-all duration-300"
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-foreground/60">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono tabular-nums">
          <span>Net {formatUsdc(stall.netReceived)}</span>
          <span aria-hidden="true">·</span>
          <span>Fee {formatUsdc(stall.feeAmount)}</span>
          <span aria-hidden="true">·</span>
          <span>
            {stall.tabsServed} {stall.tabsServed === 1 ? "tab" : "tabs"}
          </span>
          {stall.shortfall > 0n && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-700 dark:text-amber-400">
                Shortfall {formatUsdc(stall.shortfall)}
              </span>
            </>
          )}
        </div>
        <a
          href={explorerAddressUrl(stall.address)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[11px] text-foreground/55 underline decoration-foreground/25 underline-offset-2 hover:text-foreground"
        >
          {shortAddress(stall.address)}
        </a>
      </div>
    </li>
  );
}

export function DashboardView() {
  const { connection } = useConnection();
  const isOffline = useIsOffline();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [settledVersion, setSettledVersion] = useState(-1);

  const eventAddress = EVENT_ADDRESS;

  useEffect(() => {
    if (!eventAddress || isOffline) {
      return;
    }
    let stale = false;
    fetchDashboardData(connection, PROGRAM_ID, eventAddress).then(
      (snapshot) => {
        if (!stale) {
          setData(snapshot);
          setError(null);
          setSettledVersion(version);
        }
      },
      (err: unknown) => {
        if (!stale) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not load event accounts from devnet.",
          );
          setSettledVersion(version);
        }
      },
    );
    return () => {
      stale = true;
    };
  }, [connection, eventAddress, isOffline, version]);

  const handleRefresh = useCallback(() => {
    setVersion((current) => current + 1);
  }, []);

  if (!eventAddress) {
    return (
      <Notice tone="warning">
        No event configured. Set <code>NEXT_PUBLIC_EVENT</code> in{" "}
        <code>app/.env.local</code> using an address from{" "}
        <code>scripts/devnet.json</code>.
      </Notice>
    );
  }

  const isFetching = !isOffline && settledVersion !== version;
  const loading = isFetching && data === null;
  const refreshing = isFetching && data !== null;

  const settled = data ? hasSettled(data.event.settleTs) : false;
  const maxStallGross = data
    ? data.stalls.reduce(
        (max, stall) => (stall.grossClaimed > max ? stall.grossClaimed : max),
        0n,
      )
    : 0n;

  const stallNameByAddress = new Map(
    (data?.stalls ?? []).map((stall) => [stall.address, stall.name]),
  );

  const claimedPct = data
    ? ratioPercent(data.totals.claimed, data.totals.deposited)
    : 0;
  const vaultPct = data
    ? ratioPercent(data.totals.remainingInVault, data.totals.deposited)
    : 0;
  const refundedPct = data
    ? ratioPercent(data.totals.refunded, data.totals.deposited)
    : 0;
  const openTabsCount = data
    ? data.tabs.filter((tab) => !tab.refunded).length
    : 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-foreground/65">
            Live devnet ledger for this event.
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard/entrance-qr"
              className="min-h-9 inline-flex items-center rounded-lg border border-foreground/20 px-3 text-xs font-medium transition-colors hover:bg-foreground/5"
            >
              Entrance QR
            </Link>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={isOffline || loading || refreshing}
              className="min-h-9 rounded-lg border border-foreground/20 px-3 text-xs font-medium transition-colors hover:bg-foreground/5 disabled:opacity-40"
            >
              {refreshing ? "Refreshing…" : "Refresh"}
            </button>
          </div>
          {data && (
            <span className="font-mono text-[11px] tabular-nums text-foreground/50">
              Updated {formatUpdatedTime(data.fetchedAt)}
            </span>
          )}
        </div>
      </header>

      {isOffline && (
        <Notice tone="warning">
          Offline mode is active. Reconnect to load live balances and claims
          from Solana devnet.
        </Notice>
      )}

      {error && (
        <Notice tone="error">
          {error}
        </Notice>
      )}

      {loading && !data ? (
        <LoadingSkeleton />
      ) : data ? (
        <>
          {/* Event status bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-foreground/65">
            <div className="flex items-center gap-2">
              <span
                className={`inline-block h-2 w-2 rounded-full ${
                  settled ? "bg-foreground/40" : "bg-emerald-500"
                }`}
                aria-hidden="true"
              />
              <span className="font-medium text-foreground">
                {settled ? "Refunds open" : "Claims open"}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {settled ? "Settled" : "Refunds"} {formatDateTime(data.event.settleTs)}
              </span>
            </div>
            <a
              href={explorerAddressUrl(data.event.address)}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[11px] underline decoration-foreground/25 underline-offset-2 hover:text-foreground"
            >
              Event {shortAddress(data.event.address)} ↗
            </a>
          </div>

          {/* Vault Ledger Hero */}
          <section
            aria-label="Event vault summary"
            className="flex flex-col gap-4 rounded-xl border border-foreground/12 bg-foreground/[0.025] p-4"
          >
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                Total Deposited
              </span>
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-3xl font-semibold tabular-nums tracking-tight">
                  {formatUsdc(data.totals.deposited)}
                </span>
                <span className="text-sm text-foreground/55">USDC</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-foreground/10"
                role="img"
                aria-label={`Deposited funds breakdown: ${claimedPct.toFixed(0)}% claimed, ${vaultPct.toFixed(0)}% in vault, ${refundedPct.toFixed(0)}% refunded`}
              >
                {claimedPct > 0 && (
                  <div
                    className="h-full bg-foreground"
                    style={{ width: `${claimedPct}%` }}
                  />
                )}
                {vaultPct > 0 && (
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500"
                    style={{ width: `${vaultPct}%` }}
                  />
                )}
                {refundedPct > 0 && (
                  <div
                    className="h-full bg-foreground/35"
                    style={{ width: `${refundedPct}%` }}
                  />
                )}
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-foreground/65">
                <span className="flex items-center gap-1.5 font-mono tabular-nums">
                  <span className="inline-block h-2 w-2 rounded-full bg-foreground" />
                  Claimed {formatUsdc(data.totals.claimed)}
                </span>
                <span className="flex items-center gap-1.5 font-mono tabular-nums">
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-600 dark:bg-emerald-500" />
                  In vault {formatUsdc(data.totals.remainingInVault)}
                </span>
                <span className="flex items-center gap-1.5 font-mono tabular-nums">
                  <span className="inline-block h-2 w-2 rounded-full bg-foreground/35" />
                  Refunded {formatUsdc(data.totals.refunded)}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-foreground/10 pt-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="text-foreground/60">Vault balance:</span>
                <span className="font-mono font-medium tabular-nums">
                  {formatUsdc(data.totals.vaultBalance)} USDC
                </span>
                <span
                  className={
                    data.totals.vaultMatchesLedger
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-700 dark:text-amber-400"
                  }
                >
                  {data.totals.vaultMatchesLedger
                    ? "· Verified"
                    : "· Differs from tabs"}
                </span>
              </div>
              <a
                href={explorerAddressUrl(data.event.vault)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] text-foreground/55 underline decoration-foreground/25 underline-offset-2 hover:text-foreground"
              >
                Vault ↗
              </a>
            </div>
          </section>

          {/* Key Metrics 2x2 */}
          <section aria-label="Key metrics" className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 rounded-xl border border-foreground/10 p-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                Claimed Sales
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums">
                {formatUsdc(data.totals.claimed)}{" "}
                <span className="text-xs font-normal text-foreground/55">
                  USDC
                </span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-foreground/55">
                Net stalls: {formatUsdc(data.totals.stallNet)}
              </span>
            </div>

            <div className="flex flex-col gap-1 rounded-xl border border-foreground/10 p-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                Festival Fees
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums">
                {formatUsdc(data.totals.fees)}{" "}
                <span className="text-xs font-normal text-foreground/55">
                  USDC
                </span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-foreground/55">
                {formatBps(data.event.feeBps)} split on claim
              </span>
            </div>

            <div className="flex flex-col gap-1 rounded-xl border border-foreground/10 p-3.5">
              <span className="text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                Refundable
              </span>
              <span className="font-mono text-lg font-semibold tabular-nums">
                {formatUsdc(data.totals.remainingInVault)}{" "}
                <span className="text-xs font-normal text-foreground/55">
                  USDC
                </span>
              </span>
              <span className="font-mono text-[11px] tabular-nums text-foreground/55">
                {openTabsCount} open {openTabsCount === 1 ? "tab" : "tabs"}
              </span>
            </div>

            <div
              className={`flex flex-col gap-1 rounded-xl border p-3.5 ${
                data.totals.shortfall > 0n
                  ? "border-amber-500/40 bg-amber-500/[0.06]"
                  : "border-foreground/10"
              }`}
            >
              <span className="text-[11px] font-medium uppercase tracking-wider text-foreground/55">
                Shortfall
              </span>
              <span
                className={`font-mono text-lg font-semibold tabular-nums ${
                  data.totals.shortfall > 0n
                    ? "text-amber-700 dark:text-amber-400"
                    : ""
                }`}
              >
                {formatUsdc(data.totals.shortfall)}{" "}
                <span className="text-xs font-normal text-foreground/55">
                  USDC
                </span>
              </span>
              <span className="text-[11px] text-foreground/55">
                {data.totals.shortfall > 0n
                  ? "Unpaid overspend"
                  : data.shortfallsIncomplete
                    ? "Recent logs partial"
                    : "All claims covered"}
              </span>
            </div>
          </section>

          <p className="border-l-2 border-foreground/20 pl-3 text-xs leading-relaxed text-foreground/65">
            Vouchers held offline on stall phones are not visible on-chain until
            claimed. This ledger shows claimed totals and emitted{" "}
            <span className="font-mono">Shortfall</span> events.
          </p>

          {/* Stall Sales */}
          <section aria-labelledby="stalls-heading" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <h2
                id="stalls-heading"
                className="text-sm font-semibold uppercase tracking-wider text-foreground/70"
              >
                Sales by Stall
              </h2>
              <span className="font-mono text-xs tabular-nums text-foreground/50">
                {data.stalls.length}{" "}
                {data.stalls.length === 1 ? "stall" : "stalls"}
              </span>
            </div>

            {data.stalls.length === 0 ? (
              <p className="rounded-xl border border-foreground/10 p-4 text-sm text-foreground/60">
                No stalls registered for this event yet.
              </p>
            ) : (
              <ul className="divide-y divide-foreground/10 rounded-xl border border-foreground/10 px-4 py-1">
                {data.stalls.map((stall) => (
                  <StallRow
                    key={stall.address}
                    stall={stall}
                    maxGross={maxStallGross}
                  />
                ))}
              </ul>
            )}
          </section>

          {/* Shortfall Events */}
          {(data.shortfalls.length > 0 || data.shortfallsIncomplete) && (
            <section
              aria-labelledby="shortfalls-heading"
              className="flex flex-col gap-3"
            >
              <div className="flex items-baseline justify-between">
                <h2
                  id="shortfalls-heading"
                  className="text-sm font-semibold uppercase tracking-wider text-foreground/70"
                >
                  Shortfall Events
                </h2>
                <span className="font-mono text-xs tabular-nums text-foreground/50">
                  {data.shortfalls.length} logged
                </span>
              </div>

              {data.shortfallsIncomplete && (
                <Notice tone="info">
                  Only the most recent event transactions were scanned for{" "}
                  <code>Shortfall</code> logs (devnet RPC limit).
                </Notice>
              )}

              {data.shortfalls.length > 0 && (
                <ul className="divide-y divide-amber-500/20 rounded-xl border border-amber-500/30 bg-amber-500/[0.04] px-4 py-1">
                  {data.shortfalls.map((item, idx) => (
                    <li
                      key={`${item.signature}-${idx}`}
                      className="flex items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate font-medium">
                          {stallNameByAddress.get(item.stall) ??
                            shortAddress(item.stall)}
                        </span>
                        <span className="font-mono text-[11px] text-foreground/60">
                          Tab {shortAddress(item.tab)}
                        </span>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-0.5">
                        <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-amber-400">
                          -{formatUsdc(item.missing)} USDC
                        </span>
                        <a
                          href={explorerTxUrl(item.signature)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[11px] text-foreground/55 underline decoration-foreground/25 underline-offset-2 hover:text-foreground"
                        >
                          Tx {shortAddress(item.signature)} ↗
                        </a>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* Attendee Tabs Table */}
          <section aria-labelledby="tabs-heading" className="flex flex-col gap-3">
            <div className="flex items-baseline justify-between">
              <h2
                id="tabs-heading"
                className="text-sm font-semibold uppercase tracking-wider text-foreground/70"
              >
                Attendee Tabs
              </h2>
              <span className="font-mono text-xs tabular-nums text-foreground/50">
                {data.tabs.length} {data.tabs.length === 1 ? "tab" : "tabs"}
              </span>
            </div>

            {data.tabs.length === 0 ? (
              <p className="rounded-xl border border-foreground/10 p-4 text-sm text-foreground/60">
                No attendee tabs opened yet.
              </p>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="tabs-table-caption"
                className={styles.tableWrapper}
              >
                <table className={styles.table}>
                  <caption id="tabs-table-caption" className="sr-only">
                    Attendee tab deposits, claimed amounts, and remaining
                    balances
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col">Attendee</th>
                      <th scope="col">Deposited</th>
                      <th scope="col">Claimed</th>
                      <th scope="col">Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tabs.map((tab) => (
                      <tr key={tab.address}>
                        <th scope="row">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={explorerAddressUrl(tab.owner)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-xs underline decoration-foreground/25 underline-offset-2 hover:text-foreground"
                            >
                              {shortAddress(tab.owner)}
                            </a>
                            {tab.refunded && (
                              <span className="rounded bg-foreground/10 px-1.5 py-0.5 text-[10px] font-medium text-foreground/65">
                                Refunded
                              </span>
                            )}
                          </div>
                        </th>
                        <td className="font-mono">
                          {formatUsdc(tab.deposited)}
                        </td>
                        <td className="font-mono">
                          {formatUsdc(tab.claimedTotal)}
                        </td>
                        <td className="font-mono font-medium">
                          {tab.refunded ? (
                            <span className="text-foreground/50">
                              0 ({formatUsdc(tab.refundedAmount)} back)
                            </span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">
                              {formatUsdc(tab.remaining)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

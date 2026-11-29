"use client";

import { useConnection } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Notice } from "@/components/notice";
import { useT } from "@/components/preferences-provider";
import { EVENT_ADDRESS, PROGRAM_ID } from "@/lib/config";
import { formatDateTime } from "@/lib/format-date";
import { hasSettled } from "@/lib/program/accounts";
import { formatUsdc } from "@/lib/usdc";
import { useIsOffline } from "@/lib/use-is-offline";
import styles from "./dashboard.module.css";
import {
  buildLedgerCsv,
  buildLedgerJson,
  downloadTextFile,
} from "./export-ledger";
import { fetchDashboardData } from "./fetch-dashboard";
import { formatCountdown, triggerSponsoredRefund } from "./refund";
import type { DashboardData, StallSummary, TabSummary } from "./types";

const EXPLORER_CLUSTER = process.env.NEXT_PUBLIC_CLUSTER || "devnet";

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
    <div
      className="flex flex-col gap-5"
      aria-busy="true"
      aria-label="Loading dashboard"
    >
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
      </div>
      <div className="glass-panel h-28 animate-pulse rounded-2xl" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="glass-panel h-52 animate-pulse rounded-2xl lg:col-span-5" />
        <div className="glass-panel h-52 animate-pulse rounded-2xl lg:col-span-7" />
      </div>
    </div>
  );
}

function StallCard({
  stall,
  maxGross,
}: {
  stall: StallSummary;
  maxGross: bigint;
}) {
  const barWidth = maxGross > 0n ? ratioPercent(stall.grossClaimed, maxGross) : 0;

  return (
    <li className="glass-panel flex flex-col gap-3 rounded-2xl p-4 transition-colors hover:border-white/15">
      <div className="flex items-baseline justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-semibold text-white">
            {stall.name}
          </span>
          {!stall.active && (
            <span className="shrink-0 rounded-full border border-white/15 bg-white/[0.06] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wide text-white/55">
              Inactive
            </span>
          )}
        </div>
        <div className="shrink-0 font-mono text-sm font-semibold text-[#14F195] tabular-nums">
          {formatUsdc(stall.grossClaimed)}{" "}
          <span className="text-xs font-normal text-white/50">USDC</span>
        </div>
      </div>

      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]"
        aria-hidden="true"
      >
        <div
          className="solana-gradient-bg h-full rounded-full transition-all duration-300"
          style={{ width: `${barWidth}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-white/55">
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
              <span className="font-medium text-amber-300">
                Shortfall {formatUsdc(stall.shortfall)}
              </span>
            </>
          )}
        </div>
        <a
          href={explorerAddressUrl(stall.address)}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[11px] text-white/45 underline decoration-white/20 underline-offset-2 hover:text-[#14F195]"
        >
          {shortAddress(stall.address)} ↗
        </a>
      </div>
    </li>
  );
}

export function DashboardView() {
  const { connection } = useConnection();
  const isOffline = useIsOffline();
  const t = useT();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [settledVersion, setSettledVersion] = useState(-1);
  const [nowSeconds, setNowSeconds] = useState<number | null>(null);
  const [refundingTab, setRefundingTab] = useState<string | null>(null);
  const [refundingAll, setRefundingAll] = useState(false);
  const [refundNotice, setRefundNotice] = useState<{
    tone: "info" | "error";
    text: string;
    signature?: string;
  } | null>(null);

  const eventAddress = EVENT_ADDRESS;

  useEffect(() => {
    const tick = () => setNowSeconds(Math.floor(Date.now() / 1000));
    const timer = setInterval(tick, 1_000);
    return () => clearInterval(timer);
  }, []);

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

  const handleRefundOne = useCallback(
    async (tab: TabSummary) => {
      if (!data || isOffline || refundingTab || refundingAll) {
        return;
      }
      setRefundingTab(tab.address);
      setRefundNotice(null);
      try {
        const signature = await triggerSponsoredRefund(connection, PROGRAM_ID, {
          event: new PublicKey(data.event.address),
          mint: new PublicKey(data.event.mint),
          vault: new PublicKey(data.event.vault),
          tab: new PublicKey(tab.address),
          owner: new PublicKey(tab.owner),
        });
        setRefundNotice({
          tone: "info",
          text: `Refunded ${formatUsdc(tab.remaining)} USDC to ${shortAddress(tab.owner)} (0 SOL gas).`,
          signature,
        });
        setVersion((current) => current + 1);
      } catch (err) {
        setRefundNotice({
          tone: "error",
          text: err instanceof Error ? err.message : "Refund failed.",
        });
      } finally {
        setRefundingTab(null);
      }
    },
    [connection, data, isOffline, refundingAll, refundingTab],
  );

  const handleRefundAll = useCallback(async () => {
    if (!data || isOffline || refundingTab || refundingAll) {
      return;
    }
    const targets = data.tabs.filter((tab) => !tab.refunded);
    if (targets.length === 0) {
      return;
    }
    setRefundingAll(true);
    setRefundNotice(null);
    let succeeded = 0;
    let lastSig: string | undefined;
    try {
      for (const tab of targets) {
        setRefundingTab(tab.address);
        lastSig = await triggerSponsoredRefund(connection, PROGRAM_ID, {
          event: new PublicKey(data.event.address),
          mint: new PublicKey(data.event.mint),
          vault: new PublicKey(data.event.vault),
          tab: new PublicKey(tab.address),
          owner: new PublicKey(tab.owner),
        });
        succeeded += 1;
      }
      setRefundNotice({
        tone: "info",
        text: `Refunded ${succeeded} ${succeeded === 1 ? "tab" : "tabs"} back to attendee wallets (0 SOL gas).`,
        signature: lastSig,
      });
      setVersion((current) => current + 1);
    } catch (err) {
      setRefundNotice({
        tone: "error",
        text:
          succeeded > 0
            ? `Refunded ${succeeded}/${targets.length} tabs before error: ${err instanceof Error ? err.message : "Refund failed."}`
            : err instanceof Error
              ? err.message
              : "Refund failed.",
        signature: lastSig,
      });
      if (succeeded > 0) {
        setVersion((current) => current + 1);
      }
    } finally {
      setRefundingTab(null);
      setRefundingAll(false);
    }
  }, [connection, data, isOffline, refundingAll, refundingTab]);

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

  const currentSeconds =
    nowSeconds ?? (data ? Math.floor(data.fetchedAt / 1000) : 0);
  const settled = data ? hasSettled(data.event.settleTs, currentSeconds) : false;
  const secondsUntilRefund = data
    ? Math.max(0, data.event.settleTs - currentSeconds)
    : 0;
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
    <div className="flex w-full flex-col gap-6 lg:glass-panel lg:rounded-3xl lg:p-8">
      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {t.dashboard.title}
            </h1>
            {data && (
              <span
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-semibold ${
                  data.totals.vaultMatchesLedger
                    ? "border-[#14F195]/40 bg-[#14F195]/14 text-[#14F195]"
                    : "border-amber-400/40 bg-amber-400/14 text-amber-300"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    data.totals.vaultMatchesLedger
                      ? "bg-[#14F195] shadow-[0_0_10px_#14F195]"
                      : "bg-amber-300"
                  }`}
                  aria-hidden="true"
                />
                {data.totals.vaultMatchesLedger
                  ? "Vault Verified"
                  : "Vault Mismatch"}
              </span>
            )}
          </div>
          {data ? (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/55">
              <span className="font-medium text-white/85">
                {settled ? "Refunds open (0 SOL)" : "Claims open"}
              </span>
              <span aria-hidden="true">·</span>
              {settled ? (
                <span>Settled {formatDateTime(data.event.settleTs)}</span>
              ) : (
                <span className="font-mono tabular-nums text-[#14F195]">
                  {t.dashboard.refundsUnlockIn} {formatCountdown(secondsUntilRefund)}
                </span>
              )}
              <span aria-hidden="true">·</span>
              <a
                href={explorerAddressUrl(data.event.address)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono text-[11px] underline decoration-white/20 underline-offset-2 hover:text-[#14F195]"
              >
                Event {shortAddress(data.event.address)} ↗
              </a>
            </div>
          ) : (
            <p className="text-sm text-white/55">
              Live on-chain vault, stall claims and attendee balances.
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data && (
            <span className="hidden font-mono text-[11px] tabular-nums text-white/45 sm:inline">
              Updated {formatUpdatedTime(data.fetchedAt)}
            </span>
          )}
          {data && (
            <>
              <button
                type="button"
                onClick={() => {
                  const stamp = new Date(data.fetchedAt)
                    .toISOString()
                    .slice(0, 10);
                  downloadTextFile(
                    `tab-ledger-${stamp}.csv`,
                    buildLedgerCsv(data),
                    "text/csv;charset=utf-8",
                  );
                }}
                className="min-h-9 cursor-pointer rounded-full border border-white/15 bg-white/[0.05] px-3.5 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:border-[#03E1FF]/60 hover:bg-white/[0.09]"
              >
                {t.dashboard.exportCsv}
              </button>
              <button
                type="button"
                onClick={() => {
                  const stamp = new Date(data.fetchedAt)
                    .toISOString()
                    .slice(0, 10);
                  downloadTextFile(
                    `tab-ledger-${stamp}.json`,
                    buildLedgerJson(data),
                    "application/json;charset=utf-8",
                  );
                }}
                className="min-h-9 cursor-pointer rounded-full border border-white/15 bg-white/[0.05] px-3 font-mono text-xs font-medium text-white/80 backdrop-blur-md transition-all hover:border-[#03E1FF]/60 hover:bg-white/[0.09]"
              >
                {t.dashboard.exportJson}
              </button>
            </>
          )}
          <Link
            href="/dashboard/entrance-qr"
            className="min-h-9 inline-flex items-center rounded-full border border-white/15 bg-white/[0.05] px-4 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:border-[#9945FF]/60 hover:bg-white/[0.09]"
          >
            {t.dashboard.entranceQr}
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isOffline || loading || refreshing}
            className="min-h-9 cursor-pointer rounded-full border border-white/15 bg-white/[0.05] px-4 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:border-[#14F195]/55 hover:bg-white/[0.09] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {refreshing ? t.dashboard.refreshing : t.dashboard.refresh}
          </button>
        </div>
      </header>

      {isOffline && (
        <Notice tone="warning">
          Offline mode is active. Reconnect to load live balances and claims
          from Solana devnet.
        </Notice>
      )}

      {error && <Notice tone="error">{error}</Notice>}

      {loading && !data ? (
        <LoadingSkeleton />
      ) : data ? (
        <>
          {/* KPI Glass Grid */}
          <section
            aria-label="Key metrics"
            className="grid grid-cols-2 gap-3.5 lg:grid-cols-4"
          >
            <div className="glass-kpi flex flex-col justify-between gap-2 rounded-2xl p-4 sm:p-5">
              <div className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums sm:text-[26px]">
                {formatUsdc(data.totals.deposited)}{" "}
                <span className="text-xs font-medium text-white/45 sm:text-sm">
                  USDC
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-white/60">
                  Total Deposited
                </span>
                <a
                  href={explorerAddressUrl(data.event.vault)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[11px] text-white/45 underline decoration-white/20 underline-offset-2 hover:text-[#14F195]"
                >
                  Vault {formatUsdc(data.totals.vaultBalance)} USDC ↗
                </a>
              </div>
            </div>

            <div className="glass-kpi flex flex-col justify-between gap-2 rounded-2xl p-4 sm:p-5">
              <div className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums sm:text-[26px]">
                {formatUsdc(data.totals.claimed)}{" "}
                <span className="text-xs font-medium text-white/45 sm:text-sm">
                  USDC
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-white/60">
                  Claimed Sales
                </span>
                <span className="font-mono text-[11px] tabular-nums text-white/45">
                  Net stalls: {formatUsdc(data.totals.stallNet)} USDC
                </span>
              </div>
            </div>

            <div className="glass-kpi flex flex-col justify-between gap-2 rounded-2xl p-4 sm:p-5">
              <div className="font-mono text-2xl font-bold tracking-tight text-white tabular-nums sm:text-[26px]">
                {formatUsdc(data.totals.fees)}{" "}
                <span className="text-xs font-medium text-white/45 sm:text-sm">
                  USDC
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-white/60">
                  Festival Fees
                </span>
                <span className="font-mono text-[11px] tabular-nums text-white/45">
                  {formatBps(data.event.feeBps)} split on claim
                </span>
              </div>
            </div>

            <div
              className={`glass-kpi flex flex-col justify-between gap-2 rounded-2xl p-4 sm:p-5 ${
                data.totals.shortfall > 0n
                  ? "border-amber-400/40 bg-amber-500/[0.08]"
                  : ""
              }`}
            >
              <div
                className={`font-mono text-2xl font-bold tracking-tight tabular-nums sm:text-[26px] ${
                  data.totals.shortfall > 0n
                    ? "text-amber-300"
                    : "text-[#14F195]"
                }`}
              >
                {formatUsdc(
                  data.totals.shortfall > 0n
                    ? data.totals.shortfall
                    : data.totals.remainingInVault,
                )}{" "}
                <span className="text-xs font-medium text-white/45 sm:text-sm">
                  USDC
                </span>
              </div>
              <div className="flex flex-col gap-0.5">
                <span className="text-xs font-medium text-white/60">
                  {data.totals.shortfall > 0n ? "Shortfall" : "Refundable"}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-white/45">
                  {data.totals.shortfall > 0n
                    ? `In vault: ${formatUsdc(data.totals.remainingInVault)} USDC`
                    : `${openTabsCount} open ${openTabsCount === 1 ? "tab" : "tabs"} · 0 shortfall`}
                </span>
              </div>
            </div>
          </section>

          {/* Pool Utilization Bar (Solana Aurora) */}
          <section
            aria-label="Pool utilization"
            className="glass-panel-aurora flex flex-col gap-3.5 rounded-2xl p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-sm font-medium text-white">
                Festival Pool Utilization
              </span>
              <span className="font-mono text-xs tabular-nums text-white/65">
                {formatUsdc(data.totals.claimed)} /{" "}
                {formatUsdc(data.totals.deposited)} USDC claimed (
                {claimedPct.toFixed(0)}%)
              </span>
            </div>

            <div
              className="flex h-2.5 w-full overflow-hidden rounded-full bg-white/10"
              role="img"
              aria-label={`Deposited funds breakdown: ${claimedPct.toFixed(0)}% claimed, ${vaultPct.toFixed(0)}% in vault, ${refundedPct.toFixed(0)}% refunded`}
            >
              {claimedPct > 0 && (
                <div
                  className="solana-gradient-bg h-full transition-all duration-500"
                  style={{ width: `${claimedPct}%` }}
                />
              )}
              {vaultPct > 0 && (
                <div
                  className="h-full bg-[#14F195]/30 transition-all duration-500"
                  style={{ width: `${vaultPct}%` }}
                />
              )}
              {refundedPct > 0 && (
                <div
                  className="h-full bg-white/30 transition-all duration-500"
                  style={{ width: `${refundedPct}%` }}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-white/60">
              <div className="flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="solana-gradient-bg inline-block h-2 w-2 rounded-full" />
                  Claimed {formatUsdc(data.totals.claimed)}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-[#14F195]/60" />
                  In vault {formatUsdc(data.totals.remainingInVault)}
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2 w-2 rounded-full bg-white/35" />
                  Refunded {formatUsdc(data.totals.refunded)}
                </span>
              </div>
              <span className="text-[11px] text-white/45">
                Offline vouchers appear once claimed on-chain
              </span>
            </div>
          </section>

          {/* Main 2-column grid on desktop */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Live Stalls */}
            <section
              aria-labelledby="stalls-heading"
              className="flex flex-col gap-3 lg:col-span-5"
            >
              <div className="flex items-baseline justify-between">
                <h2
                  id="stalls-heading"
                  className="text-sm font-semibold tracking-wide text-white"
                >
                  Live Stalls
                </h2>
                <span className="font-mono text-xs tabular-nums text-white/45">
                  {data.stalls.length}{" "}
                  {data.stalls.length === 1 ? "stall" : "stalls"}
                </span>
              </div>

              {data.stalls.length === 0 ? (
                <p className="glass-panel rounded-2xl p-4 text-sm text-white/55">
                  No stalls registered for this event yet.
                </p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {data.stalls.map((stall) => (
                    <StallCard
                      key={stall.address}
                      stall={stall}
                      maxGross={maxStallGross}
                    />
                  ))}
                </ul>
              )}

              {(data.shortfalls.length > 0 || data.shortfallsIncomplete) && (
                <div className="mt-2 flex flex-col gap-2.5">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-300/90">
                      Shortfall Events
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-white/45">
                      {data.shortfalls.length} logged
                    </span>
                  </div>

                  {data.shortfallsIncomplete && (
                    <Notice tone="info">
                      Scanned the latest 30 event transactions for{" "}
                      <code>Shortfall</code> logs.
                    </Notice>
                  )}

                  {data.shortfalls.length > 0 && (
                    <ul className="divide-y divide-amber-400/15 rounded-2xl border border-amber-400/30 bg-amber-500/[0.06] px-4 py-1 backdrop-blur-md">
                      {data.shortfalls.map((item, idx) => (
                        <li
                          key={`${item.signature}-${idx}`}
                          className="flex items-center justify-between gap-3 py-3 text-xs"
                        >
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="truncate font-medium text-white">
                              {stallNameByAddress.get(item.stall) ??
                                shortAddress(item.stall)}
                            </span>
                            <span className="font-mono text-[11px] text-white/55">
                              Tab {shortAddress(item.tab)}
                            </span>
                          </div>
                          <div className="flex shrink-0 flex-col items-end gap-0.5">
                            <span className="font-mono font-semibold text-amber-300 tabular-nums">
                              -{formatUsdc(item.missing)} USDC
                            </span>
                            <a
                              href={explorerTxUrl(item.signature)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-[11px] text-white/50 underline decoration-white/20 underline-offset-2 hover:text-white"
                            >
                              Tx {shortAddress(item.signature)} ↗
                            </a>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>

            {/* Attendee Tabs Table */}
            <section
              aria-labelledby="tabs-heading"
              className="flex flex-col gap-3 lg:col-span-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-baseline gap-2.5">
                  <h2
                    id="tabs-heading"
                    className="text-sm font-semibold tracking-wide text-white"
                  >
                    Attendee Tabs
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-white/45">
                    {data.tabs.length} {data.tabs.length === 1 ? "tab" : "tabs"}
                  </span>
                </div>
                {settled && openTabsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleRefundAll()}
                    disabled={isOffline || refundingAll || refundingTab !== null}
                    className="solana-cta min-h-8 cursor-pointer rounded-full border border-white/15 px-3.5 text-xs font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {refundingAll
                      ? "Refunding all…"
                      : `Refund all (${openTabsCount}) · 0 SOL`}
                  </button>
                )}
              </div>

              {refundNotice && (
                <Notice tone={refundNotice.tone}>
                  {refundNotice.text}{" "}
                  {refundNotice.signature && (
                    <a
                      href={explorerTxUrl(refundNotice.signature)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono underline underline-offset-2 hover:text-[#14F195]"
                    >
                      View tx ↗
                    </a>
                  )}
                </Notice>
              )}

              {data.tabs.length === 0 ? (
                <p className="glass-panel rounded-2xl p-4 text-sm text-white/55">
                  No attendee tabs opened yet.
                </p>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="tabs-table-caption"
                  className={`glass-panel overflow-auto rounded-2xl ${styles.tableWrapper}`}
                >
                  <table className={`w-full border-separate border-spacing-0 text-xs sm:text-[13px] ${styles.table}`}>
                    <caption id="tabs-table-caption" className="sr-only">
                      Attendee tab deposits, claimed amounts, remaining
                      balances, and status
                    </caption>
                    <thead className="sticky top-0 z-10 bg-[#0c0e16]/95 backdrop-blur-md">
                      <tr>
                        <th scope="col" className="border-b border-white/10 px-4 py-3 text-left text-[11px] font-medium uppercase tracking-wider text-white/50 whitespace-nowrap">Attendee</th>
                        <th scope="col" className="border-b border-white/10 px-4 py-3 text-right text-[11px] font-medium uppercase tracking-wider text-white/50 whitespace-nowrap">Deposited</th>
                        <th scope="col" className="border-b border-white/10 px-4 py-3 text-right text-[11px] font-medium uppercase tracking-wider text-white/50 whitespace-nowrap">Claimed</th>
                        <th scope="col" className="border-b border-white/10 px-4 py-3 text-right text-[11px] font-medium uppercase tracking-wider text-white/50 whitespace-nowrap">Balance</th>
                        <th scope="col" className="border-b border-white/10 px-4 py-3 text-right text-[11px] font-medium uppercase tracking-wider text-white/50 whitespace-nowrap">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.tabs.map((tab) => (
                        <tr key={tab.address} className="transition-colors hover:bg-white/[0.03]">
                          <th scope="row" className="border-b border-white/[0.06] px-4 py-3 text-left font-medium whitespace-nowrap">
                            <a
                              href={explorerAddressUrl(tab.owner)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-mono text-xs text-white/90 underline decoration-white/20 underline-offset-2 hover:text-[#14F195]"
                            >
                              {shortAddress(tab.owner)}
                            </a>
                          </th>
                          <td className="border-b border-white/[0.06] px-4 py-3 text-right font-mono tabular-nums text-white/85 whitespace-nowrap">
                            {formatUsdc(tab.deposited)} USDC
                          </td>
                          <td className="border-b border-white/[0.06] px-4 py-3 text-right font-mono tabular-nums text-white/85 whitespace-nowrap">
                            {formatUsdc(tab.claimedTotal)} USDC
                          </td>
                          <td className="border-b border-white/[0.06] px-4 py-3 text-right font-mono font-medium tabular-nums whitespace-nowrap">
                            {tab.refunded ? (
                              <span className="text-white/45">
                                0 ({formatUsdc(tab.refundedAmount)} back)
                              </span>
                            ) : (
                              <span className="text-white">
                                {formatUsdc(tab.remaining)} USDC
                              </span>
                            )}
                          </td>
                          <td className="border-b border-white/[0.06] px-4 py-3 text-right whitespace-nowrap">
                            {tab.refunded ? (
                              <span className="inline-flex rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-medium text-white/60">
                                Refunded
                              </span>
                            ) : settled ? (
                              <button
                                type="button"
                                onClick={() => void handleRefundOne(tab)}
                                disabled={
                                  isOffline ||
                                  refundingAll ||
                                  refundingTab !== null
                                }
                                className="cursor-pointer rounded-full border border-[#14F195]/40 bg-[#14F195]/15 px-3 py-0.5 text-[11px] font-semibold text-[#14F195] transition-colors hover:bg-[#14F195]/25 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {refundingTab === tab.address
                                  ? "Refunding…"
                                  : "Refund"}
                              </button>
                            ) : (
                              <span className="inline-flex rounded-full border border-[#14F195]/30 bg-[#14F195]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#14F195]">
                                Open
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
          </div>
        </>
      ) : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import {
  type SpendGuardConfig,
} from "@/lib/attendee/spend-guard";
import { formatUsdc, parseUsdc } from "@/lib/usdc";

interface SpendGuardPanelProps {
  config: SpendGuardConfig;
  onChange: (next: SpendGuardConfig) => void;
}

function toInputValue(amount: bigint | null): string {
  return amount === null ? "" : formatUsdc(amount);
}

export function SpendGuardPanel({ config, onChange }: SpendGuardPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const [reserveDraft, setReserveDraft] = useState(() =>
    toInputValue(config.reserveFloor),
  );
  const [stallDraft, setStallDraft] = useState(() =>
    toInputValue(config.maxPerStall),
  );
  const [orderDraft, setOrderDraft] = useState(() =>
    toInputValue(config.maxPerOrder),
  );

  function applyField(
    field: "reserveFloor" | "maxPerStall" | "maxPerOrder",
    raw: string,
  ) {
    const trimmed = raw.trim();
    const parsed = trimmed === "" ? null : parseUsdc(trimmed);
    if (trimmed !== "" && parsed === null) return;
    onChange({
      ...config,
      enabled: true,
      [field]: parsed,
    });
  }

  function applyQuickPreset(preset: {
    reserve?: string;
    stall?: string;
    order?: string;
  }) {
    const next: SpendGuardConfig = {
      enabled: true,
      reserveFloor:
        preset.reserve !== undefined
          ? parseUsdc(preset.reserve)
          : config.reserveFloor,
      maxPerStall:
        preset.stall !== undefined
          ? parseUsdc(preset.stall)
          : config.maxPerStall,
      maxPerOrder:
        preset.order !== undefined
          ? parseUsdc(preset.order)
          : config.maxPerOrder,
    };
    if (preset.reserve !== undefined) setReserveDraft(preset.reserve);
    if (preset.stall !== undefined) setStallDraft(preset.stall);
    if (preset.order !== undefined) setOrderDraft(preset.order);
    onChange(next);
  }

  const activeRulesCount =
    (config.reserveFloor !== null ? 1 : 0) +
    (config.maxPerStall !== null ? 1 : 0) +
    (config.maxPerOrder !== null ? 1 : 0);

  return (
    <section className="glass-panel flex flex-col gap-3 rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex flex-1 items-center justify-between gap-2 text-left"
        >
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">
                Spend Guard
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-medium ${
                  config.enabled && activeRulesCount > 0
                    ? "border border-[#14F195]/40 bg-[#14F195]/15 text-[#14F195]"
                    : "border border-white/15 bg-white/[0.05] text-white/55"
                }`}
              >
                {config.enabled && activeRulesCount > 0
                  ? `${activeRulesCount} ${activeRulesCount === 1 ? "rule" : "rules"} active`
                  : "Off"}
              </span>
            </div>
            <span className="text-xs text-white/55">
              Blocks offline vouchers before signing if a limit is crossed.
            </span>
          </div>
          <span className="font-mono text-xs text-white/50">
            {expanded ? "▲" : "▼"}
          </span>
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label="Toggle Spend Guard"
          onClick={() => onChange({ ...config, enabled: !config.enabled })}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
            config.enabled
              ? "border-[#14F195]/60 bg-[#14F195]/25"
              : "border-white/15 bg-white/10"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full transition-transform ${
              config.enabled
                ? "translate-x-5.5 bg-[#14F195]"
                : "translate-x-1 bg-white/60"
            }`}
          />
        </button>
      </div>

      {expanded && (
        <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => applyQuickPreset({ reserve: "10" })}
              className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] text-white/80 hover:border-[#14F195]/50 hover:text-white"
            >
              Keep $10 for ride home
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset({ stall: "25" })}
              className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] text-white/80 hover:border-[#14F195]/50 hover:text-white"
            >
              Max $25 / stall
            </button>
            <button
              type="button"
              onClick={() => applyQuickPreset({ order: "15" })}
              className="rounded-full border border-white/15 bg-white/[0.05] px-2.5 py-1 font-mono text-[11px] text-white/80 hover:border-[#14F195]/50 hover:text-white"
            >
              Max $15 / order
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-white/65">
                Protected reserve (USDC)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 10"
                value={reserveDraft}
                onChange={(e) => {
                  setReserveDraft(e.target.value);
                  applyField("reserveFloor", e.target.value);
                }}
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#14F195]/60 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-white/65">
                Max per stall (USDC)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 25"
                value={stallDraft}
                onChange={(e) => {
                  setStallDraft(e.target.value);
                  applyField("maxPerStall", e.target.value);
                }}
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#14F195]/60 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-white/65">
                Max per order (USDC)
              </span>
              <input
                type="text"
                inputMode="decimal"
                placeholder="e.g. 15"
                value={orderDraft}
                onChange={(e) => {
                  setOrderDraft(e.target.value);
                  applyField("maxPerOrder", e.target.value);
                }}
                className="rounded-xl border border-white/15 bg-black/40 px-3 py-2 font-mono text-xs text-white placeholder:text-white/30 focus:border-[#14F195]/60 focus:outline-none"
              />
            </label>
          </div>
        </div>
      )}
    </section>
  );
}

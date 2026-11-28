import { formatUsdc } from "@/lib/usdc";

interface BalanceSummaryProps {
  available: bigint;
  deposited: bigint;
  paid: bigint;
  claimed: bigint;
}

export function BalanceSummary({
  available,
  deposited,
  paid,
  claimed,
}: BalanceSummaryProps) {
  const details = [
    ["Deposited", deposited],
    ["Paid with QR", paid],
    ["Claimed by stalls on Solana", claimed],
  ] as const;

  const pct =
    deposited > 0n
      ? Math.min(100, Math.max(0, Number((available * 1000n) / deposited) / 10))
      : 0;

  return (
    <section className="glass-panel-aurora flex flex-col gap-4 rounded-3xl p-6">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wider text-white/60">
          Attendee Pass
        </span>
        <span className="rounded-full border border-[#14F195]/30 bg-[#14F195]/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#14F195]">
          Custody-Free
        </span>
      </div>

      <div className="flex flex-col items-center gap-1 py-1 text-center">
        <h2 className="text-xs text-white/60">Available Balance</h2>
        <p
          data-testid="available-balance"
          className="font-mono text-4xl font-bold tracking-tight text-white tabular-nums"
        >
          {formatUsdc(available)}{" "}
          <span className="text-base font-medium text-white/55">USDC</span>
        </p>
      </div>

      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-white/10"
        aria-hidden="true"
      >
        <div
          className="solana-gradient-bg h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div
        className="h-px w-full bg-gradient-to-r from-transparent via-white/15 to-transparent"
        aria-hidden="true"
      />

      <dl className="flex flex-col gap-1.5 text-xs">
        {details.map(([term, amount]) => (
          <div key={term} className="flex justify-between gap-4">
            <dt className="text-white/55">{term}</dt>
            <dd className="font-mono font-medium text-white/90 tabular-nums">
              {formatUsdc(amount)} USDC
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

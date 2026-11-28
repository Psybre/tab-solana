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

  return (
    <section className="flex flex-col gap-3 rounded-xl border border-foreground/15 p-4">
      <div>
        <h2 className="text-sm text-foreground/70">Available to spend</h2>
        <p data-testid="available-balance" className="text-4xl font-semibold">
          {formatUsdc(available)} <span className="text-lg">USDC</span>
        </p>
      </div>
      <dl className="flex flex-col gap-1 text-sm">
        {details.map(([term, amount]) => (
          <div key={term} className="flex justify-between gap-4">
            <dt className="text-foreground/70">{term}</dt>
            <dd>{formatUsdc(amount)} USDC</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

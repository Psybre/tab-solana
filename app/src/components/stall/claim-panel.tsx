import type { ClaimReport } from "@/lib/stall/claim";
import type { PendingVoucher } from "@/lib/stall/vouchers";
import { formatUsdc } from "@/lib/usdc";
import { Button } from "../button";
import { Notice } from "../notice";

interface ClaimPanelProps {
  pending: PendingVoucher[];
  feeBps: number;
  isClosed: boolean;
  isOffline: boolean;
  isClaiming: boolean;
  isBusy: boolean;
  report: ClaimReport | null;
  onClaim: () => void;
}

const countVouchers = (count: number) =>
  `${count} ${count === 1 ? "voucher" : "vouchers"}`;

function ClaimResult({ report }: { report: ClaimReport }) {
  return (
    <>
      {/* "Last claim": newer vouchers may be waiting by now. */}
      {report.claimedVouchers > 0 && (
        <Notice>
          Last claim: {countVouchers(report.claimedVouchers)} settled on Solana.
        </Notice>
      )}
      {report.shortfalls.map((shortfall, index) => (
        // The same tab may run short in more than one claim.
        <Notice key={`${shortfall.tab.toBase58()}-${index}`} tone="warning">
          One customer&apos;s tab ran short: {formatUsdc(shortfall.missing)}{" "}
          USDC could not be paid.
        </Notice>
      ))}
      {report.shortfallsUnknown && (
        <Notice tone="warning">
          Some claim details could not be read: check the amounts received in
          your wallet.
        </Notice>
      )}
    </>
  );
}

export function ClaimPanel({
  pending,
  feeBps,
  isClosed,
  isOffline,
  isClaiming,
  isBusy,
  report,
  onClaim,
}: ClaimPanelProps) {
  const owed = pending.reduce((total, voucher) => total + voucher.owed, 0n);

  return (
    <section className="glass-panel flex flex-col gap-3.5 rounded-2xl p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-xs font-medium uppercase tracking-wider text-white/55">
          Waiting to be claimed
        </h2>
        <p
          data-testid="unclaimed-amount"
          className="font-mono text-3xl font-semibold tracking-tight text-white tabular-nums"
        >
          {formatUsdc(owed)}{" "}
          <span className="text-base font-normal text-white/55">USDC</span>
        </p>
        <p className="text-xs text-white/60">
          {countVouchers(pending.length)}, before the {feeBps / 100}% event fee
        </p>
      </div>
      {pending.length > 0 &&
        (isClosed ? (
          <Notice tone="warning">
            This event has closed: these vouchers can no longer be claimed.
          </Notice>
        ) : (
          <Button onClick={onClaim} disabled={isOffline || isBusy}>
            {isClaiming
              ? "Claiming: approve in your wallet…"
              : isOffline
                ? "Claim when back online"
                : "Claim now"}
          </Button>
        ))}
      {report && <ClaimResult report={report} />}
    </section>
  );
}

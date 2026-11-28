import type { Metadata } from "next";
import { Suspense } from "react";
import { VIEWS } from "@/components/views";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: VIEWS.dashboard.title };

function DashboardFallback() {
  return (
    <div className="flex w-full flex-col gap-6" aria-busy="true">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
          TAB Event Ledger
        </h1>
        <p className="text-sm text-white/55">
          Live on-chain vault, stall claims and attendee balances.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
        <div className="glass-panel h-28 animate-pulse rounded-2xl" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={<DashboardFallback />}>
      <DashboardView />
    </Suspense>
  );
}

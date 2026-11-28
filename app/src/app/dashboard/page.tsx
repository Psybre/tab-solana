import type { Metadata } from "next";
import { Suspense } from "react";
import { VIEWS } from "@/components/views";
import { DashboardView } from "./dashboard-view";

export const metadata: Metadata = { title: VIEWS.dashboard.title };

function DashboardFallback() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-sm text-foreground/65">
          Live devnet ledger for this event.
        </p>
      </div>
      <div className="h-40 animate-pulse rounded-xl border border-foreground/10 bg-foreground/[0.04]" />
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

import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { VIEWS } from "@/components/views";

export const metadata: Metadata = { title: VIEWS.dashboard.title };

// Placeholder: the dashboard itself is task T23.
export default function DashboardPage() {
  return (
    <>
      <PageIntro {...VIEWS.dashboard} />
      <p className="text-foreground/70">Coming soon.</p>
    </>
  );
}

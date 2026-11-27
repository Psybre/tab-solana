import type { Metadata } from "next";
import { DebugPayloadPreview } from "@/components/debug-payload-preview";
import { PageIntro } from "@/components/page-intro";
import { VIEWS } from "@/components/views";

export const metadata: Metadata = { title: VIEWS.attendee.label };

export default function AttendeePage() {
  return (
    <>
      <PageIntro {...VIEWS.attendee} />
      <DebugPayloadPreview />
    </>
  );
}

import type { Metadata } from "next";
import { AttendeeApp } from "@/components/attendee/attendee-app";
import { PageIntro } from "@/components/page-intro";
import { VIEWS } from "@/components/views";

export const metadata: Metadata = { title: VIEWS.attendee.title };

export default function AttendeePage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <PageIntro {...VIEWS.attendee} />
      <AttendeeApp />
    </div>
  );
}

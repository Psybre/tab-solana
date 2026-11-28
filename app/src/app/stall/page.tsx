import type { Metadata } from "next";
import { PageIntro } from "@/components/page-intro";
import { StallApp } from "@/components/stall/stall-app";
import { VIEWS } from "@/components/views";

export const metadata: Metadata = { title: VIEWS.stall.title };

export default function StallPage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-5">
      <PageIntro {...VIEWS.stall} />
      <StallApp />
    </div>
  );
}

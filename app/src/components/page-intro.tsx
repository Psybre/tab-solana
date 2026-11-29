"use client";

import { useT } from "./preferences-provider";

interface PageIntroProps {
  href?: string;
  title: string;
  description: string;
}

export function PageIntro({ href, title, description }: PageIntroProps) {
  const t = useT();

  const resolvedTitle =
    href === "/attendee"
      ? t.attendee.pageTitle
      : href === "/stall"
        ? t.stall.pageTitle
        : title;
  const resolvedDescription =
    href === "/attendee"
      ? t.attendee.pageDesc
      : href === "/stall"
        ? t.stall.pageDesc
        : description;

  return (
    <header className="flex flex-col gap-1.5">
      <h1 className="text-2xl font-semibold tracking-tight text-white">
        {resolvedTitle}
      </h1>
      <p className="text-sm leading-relaxed text-white/60">
        {resolvedDescription}
      </p>
    </header>
  );
}

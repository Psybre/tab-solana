import type { ReactNode } from "react";

const TONES = {
  info: "bg-foreground/5",
  warning: "bg-amber-100 text-amber-950",
  error: "bg-red-100 text-red-950",
} as const;

interface NoticeProps {
  tone?: keyof typeof TONES;
  children: ReactNode;
}

export function Notice({ tone = "info", children }: NoticeProps) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={`rounded-lg p-3 text-sm ${TONES[tone]}`}
    >
      {children}
    </p>
  );
}

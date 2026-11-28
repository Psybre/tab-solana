import type { ReactNode } from "react";

const TONES = {
  info: "border-white/10 bg-white/[0.04] text-white/80",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  error: "border-rose-400/30 bg-rose-500/10 text-rose-200",
} as const;

interface NoticeProps {
  tone?: keyof typeof TONES;
  children: ReactNode;
}

export function Notice({ tone = "info", children }: NoticeProps) {
  return (
    <p
      role={tone === "error" ? "alert" : undefined}
      className={`rounded-xl border px-3.5 py-3 text-sm leading-relaxed backdrop-blur-md ${TONES[tone]}`}
    >
      {children}
    </p>
  );
}

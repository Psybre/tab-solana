"use client";

import { useId, type ComponentProps } from "react";

type AmountFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
};

/** Text input for a USDC amount; parse its value with `parseUsdc`. */
export function AmountField({ label, ...props }: AmountFieldProps) {
  const inputId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-[11px] font-medium uppercase tracking-wider text-white/55"
      >
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          {...props}
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          className="min-h-14 w-full rounded-2xl border border-white/12 bg-black/60 px-4 pr-24 font-mono text-xl font-semibold text-white tabular-nums placeholder:text-white/25 focus:border-[#14F195]/60 focus:outline-none focus:ring-2 focus:ring-[#14F195]/20"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-4 flex items-center gap-2 font-mono text-xs font-semibold tracking-wide text-white/85"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#2775CA] font-sans text-[11px] font-bold text-white">
            $
          </span>
          USDC
        </span>
      </div>
    </div>
  );
}

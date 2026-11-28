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
      <label htmlFor={inputId} className="text-xs font-medium uppercase tracking-wider text-white/60">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          {...props}
          id={inputId}
          inputMode="decimal"
          autoComplete="off"
          className="min-h-13 w-full rounded-xl border border-white/12 bg-black/45 px-4 pr-16 font-mono text-lg text-white tabular-nums placeholder:text-white/25 focus:border-[#14F195]/60 focus:outline-none focus:ring-2 focus:ring-[#14F195]/20"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-4 font-mono text-xs font-semibold tracking-wide text-white/45"
        >
          USDC
        </span>
      </div>
    </div>
  );
}

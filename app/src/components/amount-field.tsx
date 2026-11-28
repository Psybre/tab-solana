"use client";

import { useId, type ComponentProps } from "react";

type AmountFieldProps = Omit<ComponentProps<"input">, "id"> & {
  label: string;
};

/** Text input for a USDC amount; parse its value with `parseUsdc`. */
export function AmountField({ label, ...props }: AmountFieldProps) {
  const inputId = useId();

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium">
        {label}
      </label>
      <input
        {...props}
        id={inputId}
        inputMode="decimal"
        autoComplete="off"
        className="min-h-12 rounded border border-foreground/25 bg-transparent px-3 text-lg"
      />
    </div>
  );
}

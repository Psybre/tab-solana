"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { readRuntimeFlags, type RuntimeFlags } from "./runtime-flags";

/** Uses `useSearchParams`, so callers must render inside `<Suspense>`. */
export function useRuntimeFlags(): RuntimeFlags {
  const searchParams = useSearchParams();
  return useMemo(() => readRuntimeFlags(searchParams), [searchParams]);
}

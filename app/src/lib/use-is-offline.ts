"use client";

import { useSyncExternalStore } from "react";
import { resolveOffline } from "./runtime-flags";
import { useRuntimeFlags } from "./use-runtime-flags";

function subscribeToConnectivity(onChange: () => void): () => void {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** True when the browser has no network or `?offline=1` is set. */
export function useIsOffline(): boolean {
  const flags = useRuntimeFlags();
  const browserOnline = useSyncExternalStore(
    subscribeToConnectivity,
    () => navigator.onLine,
    () => true,
  );
  return resolveOffline(flags, browserOnline);
}

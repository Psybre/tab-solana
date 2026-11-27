import { readRuntimeFlags } from "./runtime-flags";

/**
 * Point-in-time check for non-React code. Reads the URL on every call so it
 * stays correct across client-side navigations. Browser only.
 */
export function isOfflineNow(): boolean {
  const params = new URLSearchParams(window.location.search);
  return readRuntimeFlags(params).offline || !navigator.onLine;
}

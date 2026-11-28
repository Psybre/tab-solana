/**
 * Testing helpers required by AGENTS.md section 6, switched on from the URL:
 * `?debug=1` allows pasting QR payloads and `?offline=1` simulates no network.
 */
export interface RuntimeFlags {
  debug: boolean;
  offline: boolean;
}

export const NO_FLAGS: RuntimeFlags = { debug: false, offline: false };

const FLAG_NAMES = Object.keys(NO_FLAGS) as (keyof RuntimeFlags)[];
const ENABLED_VALUE = "1";

export function readRuntimeFlags(
  params: Pick<URLSearchParams, "get">,
): RuntimeFlags {
  return {
    debug: params.get("debug") === ENABLED_VALUE,
    offline: params.get("offline") === ENABLED_VALUE,
  };
}

/** The one definition of "offline": simulated by the flag or real. */
export function resolveOffline(
  flags: RuntimeFlags,
  browserOnline: boolean,
): boolean {
  return flags.offline || !browserOnline;
}

/** Keeps the active flags when navigating to another in-app path. */
export function withRuntimeFlags(path: string, flags: RuntimeFlags): string {
  const query = FLAG_NAMES.filter((name) => flags[name])
    .map((name) => `${name}=${ENABLED_VALUE}`)
    .join("&");

  return query ? `${path}?${query}` : path;
}

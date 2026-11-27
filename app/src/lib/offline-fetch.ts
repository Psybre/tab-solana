export class OfflineError extends Error {
  constructor() {
    super("The app is offline: network requests are disabled.");
    this.name = "OfflineError";
  }
}

/** Wraps `fetch` so that no request leaves the device while offline. */
export function createOfflineGuardedFetch(
  isOffline: () => boolean,
  baseFetch: typeof fetch = (input, init) => fetch(input, init),
): typeof fetch {
  return async (input, init) => {
    if (isOffline()) {
      throw new OfflineError();
    }
    return baseFetch(input, init);
  };
}

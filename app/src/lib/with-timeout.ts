/**
 * A flaky festival network must never leave the screen waiting forever.
 * The underlying request is not cancelled, only no longer awaited.
 */
export function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs = 6_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("The network request timed out.")),
      timeoutMs,
    );
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

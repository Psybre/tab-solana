/** The part of `localStorage` the app needs; tests pass an in-memory one. */
export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;

/**
 * Thrown instead of treating unreadable data as missing: this store holds spend
 * keys and signed totals, which must never be silently overwritten.
 */
export class CorruptDataError extends Error {
  constructor(key: string) {
    super(`Saved data is unreadable (${key}). It was left untouched.`);
    this.name = "CorruptDataError";
  }
}

export function readJson<T>(
  store: KeyValueStore,
  key: string,
  decode: (value: unknown) => T,
): T | null {
  const text = store.getItem(key);
  if (text === null) {
    return null;
  }
  try {
    return decode(JSON.parse(text));
  } catch {
    throw new CorruptDataError(key);
  }
}

/** Throws if the browser cannot persist, so callers can abort the operation. */
export function writeJson(
  store: KeyValueStore,
  key: string,
  value: unknown,
): void {
  store.setItem(key, JSON.stringify(value));
}

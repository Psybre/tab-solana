"use client";

import { useCallback, useEffect, useState } from "react";

export type Resource<T> =
  | { status: "loading" }
  | { status: "error"; error: Error }
  | { status: "ready"; data: T };

/**
 * Runs `load` and tracks its result. A new `load` function starts over; a new
 * `refreshKey` or `reload()` refreshes while the previous result stays on screen.
 */
export function useResource<T>(
  load: () => Promise<T>,
  refreshKey?: unknown,
): [Resource<T>, () => void] {
  const [version, setVersion] = useState(0);
  const [settled, setSettled] = useState<{
    load: () => Promise<T>;
    resource: Resource<T>;
  } | null>(null);

  useEffect(() => {
    let stale = false;
    const settle = (resource: Resource<T>) => {
      if (!stale) {
        setSettled({ load, resource });
      }
    };
    load().then(
      (data) => settle({ status: "ready", data }),
      (error: Error) => settle({ status: "error", error }),
    );
    return () => {
      stale = true;
    };
  }, [load, refreshKey, version]);

  const reload = useCallback(() => setVersion((current) => current + 1), []);
  const resource: Resource<T> =
    settled?.load === load ? settled.resource : { status: "loading" };
  return [resource, reload];
}

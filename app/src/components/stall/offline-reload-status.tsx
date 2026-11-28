"use client";

import { useEffect, useRef, useState } from "react";
import { prepareOfflineReload } from "@/lib/offline-ready";
import { Notice } from "../notice";

const MESSAGES = {
  preparing: "Saving this page for offline use…",
  ready: "This page can be reopened without a connection.",
  unavailable:
    "This page cannot be saved for offline use: keep it open and do not reload it while offline.",
} as const;

type Status = keyof typeof MESSAGES;

/**
 * Prepares the offline reload (production only) and says whether it worked.
 * Until it has, every change of connectivity is a chance to try again.
 */
export function OfflineReloadStatus({ isOffline }: { isOffline: boolean }) {
  const [status, setStatus] = useState<Status>("preparing");
  const isReady = useRef(false);

  useEffect(() => {
    if (isReady.current) {
      return;
    }
    let stale = false;
    const supported =
      process.env.NODE_ENV === "production" && "serviceWorker" in navigator;
    const preparation = supported
      ? prepareOfflineReload()
      : Promise.reject(new Error("Service workers are not available."));
    preparation.then(
      () => {
        if (!stale) {
          isReady.current = true;
          setStatus("ready");
        }
      },
      () => {
        if (!stale) {
          setStatus("unavailable");
        }
      },
    );
    return () => {
      stale = true;
    };
  }, [isOffline]);

  return (
    <div data-testid="offline-reload-status">
      <Notice tone={status === "unavailable" ? "warning" : "info"}>
        {MESSAGES[status]}
      </Notice>
    </div>
  );
}

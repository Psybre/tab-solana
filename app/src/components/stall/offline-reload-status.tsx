"use client";

import { useEffect, useState } from "react";
import { prepareOfflineReload } from "@/lib/offline-ready";
import { Notice } from "../notice";

const MESSAGES = {
  preparing: "Saving this page for offline use…",
  ready: "This page can be reopened without a connection.",
  unavailable:
    "This page cannot be saved for offline use: keep it open and do not reload it while offline.",
} as const;

type Status = keyof typeof MESSAGES;

/** Prepares the offline reload (production only) and says whether it worked. */
export function OfflineReloadStatus() {
  const [status, setStatus] = useState<Status>("preparing");

  useEffect(() => {
    let stale = false;
    const report = (next: Status) => {
      if (!stale) {
        setStatus(next);
      }
    };
    const supported =
      process.env.NODE_ENV === "production" && "serviceWorker" in navigator;
    const preparation = supported
      ? prepareOfflineReload()
      : Promise.reject(new Error("Service workers are not available."));
    preparation.then(
      () => report("ready"),
      () => report("unavailable"),
    );
    return () => {
      stale = true;
    };
  }, []);

  return (
    <div data-testid="offline-reload-status">
      <Notice tone={status === "unavailable" ? "warning" : "info"}>
        {MESSAGES[status]}
      </Notice>
    </div>
  );
}

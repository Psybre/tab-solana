"use client";

import { Suspense } from "react";
import { useIsOffline } from "@/lib/use-is-offline";
import { useT } from "./preferences-provider";

function OfflineStatus() {
  const isOffline = useIsOffline();
  const t = useT();

  return (
    <p role="status">
      {isOffline && (
        <span className="block border-t border-amber-400/25 bg-amber-400/15 px-4 py-1.5 text-center text-xs font-medium tracking-wide text-amber-200 backdrop-blur-md">
          {t.offline.banner}
        </span>
      )}
    </p>
  );
}

export function OfflineBadge() {
  return (
    <Suspense fallback={null}>
      <OfflineStatus />
    </Suspense>
  );
}

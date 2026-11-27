"use client";

import { Suspense } from "react";
import { useIsOffline } from "@/lib/use-is-offline";

function OfflineStatus() {
  const isOffline = useIsOffline();

  return (
    <p role="status" className="empty:hidden">
      {isOffline && (
        <span className="block bg-amber-300 px-4 py-1 text-center text-sm font-medium text-amber-950">
          Offline mode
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

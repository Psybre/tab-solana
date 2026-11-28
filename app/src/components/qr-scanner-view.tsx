"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Button } from "./button";
import { Notice } from "./notice";

interface QrScannerViewProps {
  /** Called once, with the first code the camera reads. */
  onScan: (payload: string) => void;
  onCancel: () => void;
}

export function QrScannerView({ onScan, onCancel }: QrScannerViewProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraFailed, setCameraFailed] = useState(false);
  const reportScan = useEffectEvent(onScan);

  useEffect(() => {
    let stopped = false;
    let destroy = () => {};

    async function start() {
      // Loaded on demand: the scanner needs browser APIs.
      const { default: QrScanner } = await import("qr-scanner");
      if (stopped || !videoRef.current) {
        return;
      }
      let done = false;
      const scanner = new QrScanner(
        videoRef.current,
        (result) => {
          if (!done) {
            done = true;
            reportScan(result.data);
          }
        },
        {
          returnDetailedScanResult: true,
          highlightScanRegion: true,
          preferredCamera: "environment",
        },
      );
      destroy = () => scanner.destroy();
      await scanner.start();
    }

    start().catch(() => {
      if (!stopped) {
        setCameraFailed(true);
      }
    });

    return () => {
      stopped = true;
      destroy();
    };
  }, []);

  return (
    <div className="flex flex-col gap-3">
      {cameraFailed && (
        <Notice tone="error">
          The camera is not available. Allow camera access and open the page over
          HTTPS.
        </Notice>
      )}
      <video
        ref={videoRef}
        muted
        playsInline
        className="aspect-square w-full rounded-xl bg-black object-cover"
      />
      <Button variant="secondary" onClick={onCancel}>
        Cancel
      </Button>
    </div>
  );
}

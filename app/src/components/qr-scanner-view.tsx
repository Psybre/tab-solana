"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { decodeQrFromFile } from "@/lib/qr-image-decode";
import { Button } from "./button";
import { Notice } from "./notice";
import { useT } from "./preferences-provider";

interface QrScannerViewProps {
  /** Called once, with the first code read by the camera or from a photo. */
  onScan: (payload: string) => void;
  onCancel: () => void;
}

export function QrScannerView({ onScan, onCancel }: QrScannerViewProps) {
  const t = useT();
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef(false);
  const stopLiveRef = useRef<() => void>(() => {});
  const [cameraFailed, setCameraFailed] = useState(false);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  // Live camera and photo share this, so the first code wins and the
  // payload goes to exactly the same handler either way.
  function finish(payload: string) {
    if (doneRef.current) {
      return;
    }
    doneRef.current = true;
    stopLiveRef.current();
    onScan(payload);
  }
  const reportLiveScan = useEffectEvent(finish);

  useEffect(() => {
    let stopped = false;
    let destroy = () => {};
    stopLiveRef.current = () => destroy();

    async function start() {
      // Loaded on demand: the scanner needs browser APIs.
      const { default: QrScanner } = await import("qr-scanner");
      if (stopped || !videoRef.current) {
        return;
      }
      const scanner = new QrScanner(
        videoRef.current,
        (result) => reportLiveScan(result.data),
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

  async function handlePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Cleared so the same photo can be picked again after a failure.
    input.value = "";
    if (!file || doneRef.current) {
      return;
    }
    setReadingPhoto(true);
    setPhotoFailed(false);
    try {
      finish(await decodeQrFromFile(file));
    } catch {
      setPhotoFailed(true);
    } finally {
      setReadingPhoto(false);
    }
  }

  const photoButton = (
    <Button
      variant={cameraFailed ? "primary" : "secondary"}
      disabled={readingPhoto}
      onClick={() => fileRef.current?.click()}
    >
      {readingPhoto ? t.scanner.readingPhoto : t.scanner.scanFromPhoto}
    </Button>
  );

  return (
    <div className="flex flex-col gap-3">
      {cameraFailed && (
        <Notice tone="warning">{t.scanner.cameraUnavailable}</Notice>
      )}
      {cameraFailed && photoButton}
      {photoFailed && <Notice tone="error">{t.scanner.photoNoCode}</Notice>}
      <video
        ref={videoRef}
        muted
        playsInline
        className={`aspect-square w-full rounded-xl bg-black object-cover ${cameraFailed ? "hidden" : ""}`}
      />
      {!cameraFailed && photoButton}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        aria-hidden="true"
        tabIndex={-1}
        onChange={handlePhoto}
      />
      <Button variant="secondary" onClick={onCancel}>
        {t.scanner.cancel}
      </Button>
    </div>
  );
}

/**
 * Reads a QR code from a still photo. Fallback for browsers that block the
 * live camera, such as Phantom's in-app browser: a file input with
 * `capture="environment"` still opens the phone's own camera there.
 */

/** Part of the photo to read, and the size it is shrunk to before decoding. */
export interface DecodeRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  downScaledWidth: number;
  downScaledHeight: number;
}

/** Longest side, in pixels, tried in this order. Phone photos are huge. */
export const DECODE_SIZES = [1280, 800, 1920, 560] as const;

/**
 * Regions to try, cheapest and likeliest first: the whole photo at a few
 * sizes (never enlarged), then its centre, where people aim the code.
 */
export function decodeRegions(
  width: number,
  height: number,
  sizes: readonly number[] = DECODE_SIZES,
): DecodeRegion[] {
  if (!(width > 0) || !(height > 0)) {
    return [];
  }
  const regions: DecodeRegion[] = [];
  const seen = new Set<string>();
  const add = (x: number, y: number, w: number, h: number, size: number) => {
    const scale = Math.min(1, size / Math.max(w, h));
    const downScaledWidth = Math.max(1, Math.round(w * scale));
    const downScaledHeight = Math.max(1, Math.round(h * scale));
    const key = `${x},${y},${w},${h},${downScaledWidth}`;
    if (!seen.has(key)) {
      seen.add(key);
      regions.push({ x, y, width: w, height: h, downScaledWidth, downScaledHeight });
    }
  };
  for (const size of sizes) {
    add(0, 0, width, height, size);
  }
  const cropW = Math.round(width * 0.6);
  const cropH = Math.round(height * 0.6);
  add(
    Math.round((width - cropW) / 2),
    Math.round((height - cropH) / 2),
    cropW,
    cropH,
    sizes[0] ?? 1280,
  );
  return regions;
}

/** Tries each region in turn; resolves with the first code read. */
export async function decodeFirst(
  regions: readonly DecodeRegion[],
  attempt: (region: DecodeRegion) => Promise<string>,
): Promise<string> {
  for (const region of regions) {
    try {
      const data = await attempt(region);
      if (data) {
        return data;
      }
    } catch {
      // No code at this size: try the next one.
    }
  }
  throw new Error("No QR code found in the photo.");
}

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("The photo could not be opened."));
    };
    image.src = url;
  });
}

/** Browser only. Resolves with the QR text, or throws if none is found. */
export async function decodeQrFromFile(file: Blob): Promise<string> {
  const { default: QrScanner } = await import("qr-scanner");
  const image = await loadImage(file);
  const engine = await QrScanner.createQrEngine();
  const canvas = document.createElement("canvas");
  try {
    return await decodeFirst(
      decodeRegions(image.naturalWidth, image.naturalHeight),
      async (scanRegion) =>
        (
          await QrScanner.scanImage(image, {
            scanRegion,
            qrEngine: engine,
            canvas,
            returnDetailedScanResult: true,
          })
        ).data,
    );
  } finally {
    if (engine instanceof Worker) {
      engine.terminate();
    }
  }
}

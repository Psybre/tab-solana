/** Page side of `public/sw.js`: makes sure the stall can be reopened offline. */
import { withTimeout } from "./with-timeout";

const SERVICE_WORKER_URL = "/sw.js";
const STATIC_PREFIX = "/_next/static/";
const SAVE_TIMEOUT_MS = 30_000;

/**
 * The scanner and its worker are downloaded when the camera is first opened,
 * which may be offline. Loading them now gets them saved.
 */
async function loadScannerCode(): Promise<void> {
  const { default: QrScanner } = await import("qr-scanner");
  const engine = await QrScanner.createQrEngine();
  if (engine instanceof Worker) {
    engine.terminate();
  }
}

export function buildFilesIn(urls: string[], origin: string): string[] {
  return urls.filter((url) => url.startsWith(origin + STATIC_PREFIX));
}

function askToSave(worker: ServiceWorker, urls: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => resolve(false), SAVE_TIMEOUT_MS);
    port1.onmessage = (event: MessageEvent<{ saved: boolean }>) => {
      clearTimeout(timer);
      resolve(event.data.saved);
    };
    worker.postMessage({ type: "cache", urls }, [port2]);
  });
}

/**
 * Resolves only once the page and its code are saved; throws otherwise. Every
 * wait has a limit: if the worker fails to install, `ready` never settles.
 */
export async function prepareOfflineReload(): Promise<void> {
  await navigator.serviceWorker.register(SERVICE_WORKER_URL);
  const { active } = await withTimeout(
    navigator.serviceWorker.ready,
    SAVE_TIMEOUT_MS,
  );
  await withTimeout(loadScannerCode(), SAVE_TIMEOUT_MS);
  const loaded = performance.getEntriesByType("resource").map((e) => e.name);
  const saved =
    active !== null &&
    (await askToSave(active, buildFilesIn(loaded, window.location.origin)));
  if (!saved) {
    throw new Error("Not every file of the page could be saved.");
  }
}

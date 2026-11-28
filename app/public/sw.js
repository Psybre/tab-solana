// Lets /stall open with no connection. Everything else goes to the network.
//
// One rule keeps it working: the saved stall page is only replaced once every
// file it needs is saved. That includes code it loads later (the camera
// scanner), which only the page knows, so a new page waits as "pending" until it
// reports what it loaded.

const CACHE_PREFIX = "tab-stall-";
// Bump to drop everything saved by an earlier version of this file.
const CACHE = `${CACHE_PREFIX}v1`;
const SHELL = "/stall";
/** Cache keys for pages not yet confirmed complete; never requested. */
const PENDING_PREFIX = "/__pending-stall/";
/** Build output: file names change with their content. */
const STATIC_PREFIX = "/_next/static/";
/** A weak signal must not keep the stall waiting for a page it already has. */
const NAVIGATION_TIMEOUT_MS = 4000;

async function cacheMissing(urls) {
  const cache = await caches.open(CACHE);
  await Promise.all(
    urls.map(async (url) => {
      if (!(await cache.match(url))) {
        await cache.add(url);
      }
    }),
  );
}

/** Saves `response` as the stall page, after the files its HTML mentions. */
async function saveShell(response) {
  const html = await response.clone().text();
  const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g));
  await cacheMissing([...assets]);
  const cache = await caches.open(CACHE);
  await cache.put(SHELL, response);
}

async function installShell() {
  const response = await fetch(SHELL, { cache: "reload" });
  if (!response.ok) {
    throw new Error(`${SHELL} answered ${response.status}`);
  }
  await saveShell(response);
}

/** The page of client `clientId` has its files: make it the saved one. */
async function promotePendingShell(clientId) {
  const cache = await caches.open(CACHE);
  const pending = await cache.match(PENDING_PREFIX + clientId);
  if (!pending) {
    return;
  }
  await saveShell(pending);
  const saved = await cache.keys();
  await Promise.all(
    saved
      .map((request) => new URL(request.url).pathname)
      .filter((pathname) => pathname.startsWith(PENDING_PREFIX))
      .map((pathname) => cache.delete(pathname)),
  );
}

async function deleteOldCaches() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)),
  );
}

/**
 * Stores a copy without delaying the response. A full or blocked storage must
 * never turn a good download into a failed one.
 */
function keepCopy(event, cache, key, response) {
  event.waitUntil(cache.put(key, response.clone()).catch(() => {}));
}

/** For build files: a saved copy can never be out of date. */
async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(event.request);
  if (saved) {
    return saved;
  }
  const response = await fetch(event.request);
  if (response.ok) {
    keepCopy(event, cache, event.request, response);
  }
  return response;
}

/** The newest stall page when the network answers in time, else the saved one. */
async function shellResponse(event) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(SHELL);
  const network = fetch(event.request);

  const response = saved
    ? await Promise.race([
        network.then(
          (fresh) => (fresh.ok ? fresh : saved),
          () => saved,
        ),
        new Promise((resolve) => {
          setTimeout(() => resolve(saved), NAVIGATION_TIMEOUT_MS);
        }),
      ])
    : await network;

  if (response !== saved && response.ok) {
    keepCopy(event, cache, PENDING_PREFIX + event.resultingClientId, response);
  }
  return response;
}

self.addEventListener("install", (event) => {
  event.waitUntil(installShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(deleteOldCaches().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }
  if (url.pathname.startsWith(STATIC_PREFIX)) {
    event.respondWith(cacheFirst(event));
  } else if (request.mode === "navigate" && url.pathname === SHELL) {
    event.respondWith(shellResponse(event));
  }
});

// The page lists the build files it loaded, including those fetched before this
// worker took control, and waits to hear that all of them are saved.
self.addEventListener("message", (event) => {
  if (event.data?.type !== "cache") {
    return;
  }
  const [reply] = event.ports;
  event.waitUntil(
    cacheMissing(event.data.urls)
      .then(() => promotePendingShell(event.source.id))
      .then(
        () => reply.postMessage({ saved: true }),
        () => reply.postMessage({ saved: false }),
      ),
  );
});

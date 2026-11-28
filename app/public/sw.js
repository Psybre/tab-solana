// Lets /stall open with no connection. Everything else goes to the network.

const CACHE_PREFIX = "tab-stall-";
// Bump to drop everything saved by an earlier version of this file.
const CACHE = `${CACHE_PREFIX}v1`;
const SHELL = "/stall";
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

/** Saves the stall page and the build files its HTML mentions. */
async function cacheShell() {
  const response = await fetch(SHELL, { cache: "reload" });
  if (!response.ok) {
    throw new Error(`${SHELL} answered ${response.status}`);
  }
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  await cache.put(SHELL, response);
  const assets = new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g));
  // A bad match must not stop installation: the page reports what it loaded.
  await Promise.allSettled([...assets].map((url) => cacheMissing([url])));
}

async function deleteOldCaches() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)),
  );
}

/** For build files: a saved copy can never be out of date. */
async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(request);
  if (saved) {
    return saved;
  }
  const response = await fetch(request);
  if (response.ok) {
    await cache.put(request, response.clone());
  }
  return response;
}

/** The newest stall page when the network answers in time, else the saved one. */
async function shellResponse(event) {
  const cache = await caches.open(CACHE);
  const network = fetch(event.request).then(async (response) => {
    if (response.ok) {
      await cache.put(SHELL, response.clone());
    }
    return response;
  });
  // Lets a slow answer still refresh the saved copy.
  event.waitUntil(network.catch(() => {}));

  const saved = await cache.match(SHELL);
  if (!saved) {
    return network;
  }
  const timeout = new Promise((resolve) => {
    setTimeout(() => resolve(saved), NAVIGATION_TIMEOUT_MS);
  });
  return Promise.race([
    network.then(
      (response) => (response.ok ? response : saved),
      () => saved,
    ),
    timeout,
  ]);
}

self.addEventListener("install", (event) => {
  event.waitUntil(cacheShell().then(() => self.skipWaiting()));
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
    event.respondWith(cacheFirst(request));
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
    cacheMissing(event.data.urls).then(
      () => reply.postMessage({ saved: true }),
      () => reply.postMessage({ saved: false }),
    ),
  );
});

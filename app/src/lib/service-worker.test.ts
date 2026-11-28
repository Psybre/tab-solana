/** Runs `public/sw.js` against an in-memory cache and a scripted network. */
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, it } from "vitest";

const SOURCE = readFileSync(
  fileURLToPath(new URL("../../public/sw.js", import.meta.url)),
  "utf8",
);
const ORIGIN = "https://tab.test";
const path = (target: string | { url: string }) =>
  new URL(typeof target === "string" ? target : target.url, ORIGIN).pathname;
const html = (version: string) =>
  `<script src="/_next/static/chunks/${version}.js"></script>`;

interface WorkerEvent {
  waitUntil: (work: Promise<unknown>) => void;
  respondWith?: (response: Promise<Response>) => void;
  [extra: string]: unknown;
}

function startWorker() {
  const files = new Map<string, string>();
  const network = { offline: false, delayMs: 0, storageFull: false };
  const saved = new Map<string, string>();
  const handlers = new Map<string, (event: WorkerEvent) => void>();

  const fetchFile = async (target: string | { url: string }) => {
    if (network.offline) throw new TypeError("offline");
    const body = files.get(path(target));
    if (path(target) === "/stall" && network.delayMs) {
      await new Promise((done) => setTimeout(done, network.delayMs));
    }
    return new Response(body ?? "missing", { status: body ? 200 : 404 });
  };
  const put = async (target: string | { url: string }, response: Response) => {
    const body = await response.text();
    if (network.storageFull) throw new Error("QuotaExceededError");
    saved.set(path(target), body);
  };
  const cache = {
    match: async (target: string | { url: string }) => {
      const body = saved.get(path(target));
      return body === undefined ? undefined : new Response(body);
    },
    put,
    add: async (url: string) => {
      const response = await fetchFile(url);
      if (!response.ok) throw new TypeError("bad response");
      await put(url, response);
    },
    delete: async (target: string) => saved.delete(path(target)),
    keys: async () => [...saved.keys()].map((p) => ({ url: ORIGIN + p })),
  };

  runInNewContext(SOURCE, {
    self: {
      location: { origin: ORIGIN },
      addEventListener: (type: string, handler: () => void) =>
        handlers.set(type, handler),
      skipWaiting: async () => {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
    },
    fetch: fetchFile,
    URL,
    Response,
    // The worker's 4 s navigation limit becomes 20 ms.
    setTimeout: (run: () => void) => setTimeout(run, 20),
  });

  async function dispatch(type: string, extra: Record<string, unknown> = {}) {
    const work: Promise<unknown>[] = [];
    let response: Promise<Response> | undefined;
    handlers.get(type)!({
      ...extra,
      waitUntil: (promise) => work.push(promise),
      respondWith: (promise) => (response = promise),
    });
    return { response, settled: () => Promise.all(work) };
  }

  /** A deploy serves a new page and only that version's chunks. */
  function deploy(version: string) {
    files.clear();
    files.set("/stall", html(version));
    files.set(`/_next/static/chunks/${version}.js`, version);
    files.set(`/_next/static/chunks/lazy-${version}.js`, `lazy ${version}`);
  }

  const get = (url: string, mode: string, clientId = "tab") =>
    dispatch("fetch", {
      request: { method: "GET", url: ORIGIN + url, mode },
      resultingClientId: clientId,
    });

  /** The page says which files it loaded and waits for the worker's answer. */
  async function report(urls: string[], clientId = "tab") {
    let answer: { saved: boolean } | undefined;
    const event = await dispatch("message", {
      data: { type: "cache", urls: urls.map((u) => ORIGIN + u) },
      source: { id: clientId },
      ports: [{ postMessage: (reply: { saved: boolean }) => (answer = reply) }],
    });
    await event.settled();
    return answer!.saved;
  }

  return { files, network, saved, dispatch, deploy, get, report };
}

let worker: ReturnType<typeof startWorker>;

beforeEach(async () => {
  worker = startWorker();
  worker.deploy("v1");
  await (await worker.dispatch("install")).settled();
  await worker.report(["/_next/static/chunks/lazy-v1.js"]);
});

/** Every file the saved page needs is saved too. */
function assertSavedPageWorks(version: string) {
  assert.equal(worker.saved.get("/stall"), html(version));
  assert.ok(worker.saved.has(`/_next/static/chunks/${version}.js`));
  assert.ok(worker.saved.has(`/_next/static/chunks/lazy-${version}.js`));
}

describe("service worker", () => {
  it("saves the page and its files on install", () => {
    assertSavedPageWorks("v1");
  });

  it("fails to install if a file of the page cannot be saved", async () => {
    const fresh = startWorker();
    fresh.deploy("v1");
    fresh.files.delete("/_next/static/chunks/v1.js");

    const install = await fresh.dispatch("install");

    await assert.rejects(install.settled());
    assert.equal(fresh.saved.has("/stall"), false);
  });

  it("keeps the old copy while a new page has not reported its files", async () => {
    worker.deploy("v2");

    const navigation = await worker.get("/stall", "navigate", "new");
    assert.equal(await (await navigation.response!).text(), html("v2"));
    await navigation.settled();

    assertSavedPageWorks("v1");
  });

  it("switches to the new page once all its files are saved", async () => {
    worker.deploy("v2");
    const navigation = await worker.get("/stall", "navigate", "new");
    await navigation.response;
    await navigation.settled();

    const saved = await worker.report(
      ["/_next/static/chunks/lazy-v2.js"],
      "new",
    );

    assert.equal(saved, true);
    assertSavedPageWorks("v2");
    assert.deepEqual(
      [...worker.saved.keys()].filter((p) => p.includes("pending")),
      [],
    );
  });

  it("keeps the old copy when the new page's files cannot be saved", async () => {
    worker.deploy("v2");
    const navigation = await worker.get("/stall", "navigate", "new");
    await navigation.response;
    await navigation.settled();
    worker.network.offline = true;

    const saved = await worker.report(
      ["/_next/static/chunks/lazy-v2.js"],
      "new",
    );

    assert.equal(saved, false);
    assertSavedPageWorks("v1");
  });

  it("on weak signal serves the old copy and keeps it complete", async () => {
    worker.deploy("v2");
    worker.network.delayMs = 60;

    const navigation = await worker.get("/stall", "navigate", "slow");
    assert.equal(await (await navigation.response!).text(), html("v1"));
    await navigation.settled();

    assertSavedPageWorks("v1");
  });

  it("delivers downloads even when they cannot be saved", async () => {
    worker.network.storageFull = true;
    worker.files.set("/_next/static/chunks/extra.js", "extra");

    const asset = await worker.get("/_next/static/chunks/extra.js", "cors");
    const page = await worker.get("/stall", "navigate");

    assert.equal(await (await asset.response!).text(), "extra");
    assert.equal(await (await page.response!).text(), html("v1"));
    await asset.settled();
    await page.settled();
  });
});

import { Connection } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createOfflineGuardedFetch, OfflineError } from "./offline-fetch.ts";

function createRecordingFetch() {
  const requested: string[] = [];
  const baseFetch: typeof fetch = async (input) => {
    requested.push(String(input));
    return new Response("ok");
  };
  return { requested, baseFetch };
}

describe("createOfflineGuardedFetch", () => {
  it("forwards requests while online", async () => {
    const { requested, baseFetch } = createRecordingFetch();
    const guarded = createOfflineGuardedFetch(() => false, baseFetch);

    await guarded("https://rpc.test");

    assert.deepEqual(requested, ["https://rpc.test"]);
  });

  it("rejects without touching the network while offline", async () => {
    const { requested, baseFetch } = createRecordingFetch();
    const guarded = createOfflineGuardedFetch(() => true, baseFetch);

    await assert.rejects(guarded("https://rpc.test"), OfflineError);
    assert.deepEqual(requested, []);
  });

  it("checks connectivity on every request", async () => {
    const { requested, baseFetch } = createRecordingFetch();
    let offline = true;
    const guarded = createOfflineGuardedFetch(() => offline, baseFetch);

    await assert.rejects(guarded("https://rpc.test/1"), OfflineError);
    offline = false;
    await guarded("https://rpc.test/2");

    assert.deepEqual(requested, ["https://rpc.test/2"]);
  });

  it("blocks RPC calls made through a web3.js Connection", async () => {
    const { requested, baseFetch } = createRecordingFetch();
    const connection = new Connection("https://rpc.test", {
      fetch: createOfflineGuardedFetch(() => true, baseFetch),
    });

    await assert.rejects(connection.getSlot(), OfflineError);
    assert.deepEqual(requested, []);
  });
});

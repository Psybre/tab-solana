import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  NO_FLAGS,
  readRuntimeFlags,
  resolveOffline,
  withRuntimeFlags,
} from "./runtime-flags.ts";

describe("readRuntimeFlags", () => {
  it("is off when the URL has no flags", () => {
    assert.deepEqual(readRuntimeFlags(new URLSearchParams("")), NO_FLAGS);
  });

  it("enables each flag only with the value 1", () => {
    assert.deepEqual(readRuntimeFlags(new URLSearchParams("debug=1")), {
      debug: true,
      offline: false,
    });
    assert.deepEqual(
      readRuntimeFlags(new URLSearchParams("debug=true&offline=0")),
      NO_FLAGS,
    );
  });
});

describe("resolveOffline", () => {
  it("is offline when simulated or when the browser has no network", () => {
    const simulated = { ...NO_FLAGS, offline: true };

    assert.equal(resolveOffline(NO_FLAGS, true), false);
    assert.equal(resolveOffline(simulated, true), true);
    assert.equal(resolveOffline(NO_FLAGS, false), true);
  });
});

describe("withRuntimeFlags", () => {
  it("leaves the path untouched when no flag is active", () => {
    assert.equal(withRuntimeFlags("/stall", NO_FLAGS), "/stall");
  });

  it("carries every active flag to the next path", () => {
    assert.equal(
      withRuntimeFlags("/stall", { debug: true, offline: true }),
      "/stall?debug=1&offline=1",
    );
  });
});

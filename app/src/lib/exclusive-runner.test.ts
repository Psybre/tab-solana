import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createExclusiveRunner } from "./exclusive-runner";

/** A task that finishes only when the test says so. */
function controlled(log: string[], name: string) {
  let finish!: () => void;
  const done = new Promise<void>((resolve) => (finish = resolve));
  const task = async () => {
    log.push(name);
    await done;
  };
  return { task, finish };
}

describe("createExclusiveRunner", () => {
  it("runs a queued task after the current one, never alongside it", async () => {
    const log: string[] = [];
    const runner = createExclusiveRunner();
    const update = controlled(log, "update");
    const claim = controlled(log, "claim");

    const first = runner.run(update.task);
    await runner.run(claim.task, { whenBusy: "queue" });
    assert.deepEqual(log, ["update"]);
    claim.finish();
    update.finish();
    await first;

    assert.deepEqual(log, ["update", "claim"]);
  });

  it("skips by default and can cancel what is queued", async () => {
    const log: string[] = [];
    const runner = createExclusiveRunner();
    const update = controlled(log, "update");

    const first = runner.run(update.task);
    await runner.run(controlled(log, "skipped").task);
    await runner.run(controlled(log, "cancelled").task, {
      whenBusy: "queue",
    });
    runner.cancelQueued();
    update.finish();
    await first;

    assert.deepEqual(log, ["update"]);
  });
});

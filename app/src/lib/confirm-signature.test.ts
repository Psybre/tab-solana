import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  UnconfirmedTransactionError,
  waitForConfirmation,
  type ConfirmationSource,
} from "./confirm-signature";

type Status = { err: unknown; confirmationStatus: "processed" | "confirmed" };

/** A cluster scripted per test; `null` height means the request fails. */
function cluster(script: {
  height?: () => number | null;
  status?: () => Status | null | "unreachable";
}): ConfirmationSource {
  return {
    getBlockHeight: async () => {
      const height = script.height ? script.height() : 1;
      if (height === null) throw new Error("fetch failed");
      return height;
    },
    getSignatureStatuses: async () => {
      const status = script.status ? script.status() : null;
      if (status === "unreachable") throw new Error("fetch failed");
      return {
        context: { slot: 1 },
        value: [status && { slot: 1, confirmations: 1, ...status }],
      };
    },
  } as ConfirmationSource;
}

const wait = (source: ConfirmationSource) =>
  waitForConfirmation(source, "signature", 100, { timeoutMs: 60, pollMs: 5 });

const confirmed: Status = { err: null, confirmationStatus: "confirmed" };

describe("waitForConfirmation", () => {
  it("waits past the processed stage until confirmed", async () => {
    const stages: Status[] = [
      { err: null, confirmationStatus: "processed" },
      confirmed,
    ];

    await wait(cluster({ status: () => stages.shift() ?? confirmed }));
  });

  it("reports a transaction that failed on chain", async () => {
    const source = cluster({
      status: () => ({ err: "boom", confirmationStatus: "confirmed" }),
    });

    await assert.rejects(wait(source), /failed.*boom/);
  });

  it("says it expired only when the cluster confirms it is unknown", async () => {
    await assert.rejects(wait(cluster({ height: () => 101 })), /expired/);
  });

  it("succeeds if it landed even though the blockhash has expired", async () => {
    await wait(cluster({ height: () => 101, status: () => confirmed }));
  });

  it("gives up with an unknown result when the network is gone", async () => {
    const offline = cluster({
      height: () => null,
      status: () => "unreachable",
    });

    await assert.rejects(wait(offline), UnconfirmedTransactionError);
  });

  it("never calls it expired while the status cannot be read", async () => {
    const halfDown = cluster({
      height: () => 101,
      status: () => "unreachable",
    });

    await assert.rejects(wait(halfDown), UnconfirmedTransactionError);
  });
});

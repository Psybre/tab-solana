import { Keypair, type AccountInfo, type PublicKey } from "@solana/web3.js";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createMemoryStore } from "../memory-store";
import {
  AccountUnavailableError,
  readProgramAccount,
  waitForAccount,
  type AccountReader,
} from "./account-reader";

const programId = Keypair.generate().publicKey;
const address = Keypair.generate().publicKey;

function accountOwnedBy(owner: PublicKey, text: string): AccountInfo<Buffer> {
  return {
    owner,
    data: Buffer.from(text),
    executable: false,
    lamports: 1,
  };
}

/** A fake chain whose answer and connectivity each test can change. */
function setUp(initial: AccountInfo<Buffer> | null) {
  const network = {
    info: initial,
    offline: false,
    fail: false,
    hang: false,
    calls: 0,
  };
  const reader: AccountReader = {
    store: createMemoryStore(),
    programId,
    timeoutMs: 20,
    isOffline: () => network.offline,
    connection: {
      getAccountInfo: async () => {
        network.calls += 1;
        if (network.fail) throw new Error("fetch failed");
        if (network.hang) await new Promise(() => {});
        return network.info;
      },
    },
  };
  return { network, reader };
}

const read = async (reader: AccountReader) =>
  (await readProgramAccount(reader, address))?.toString() ?? null;

describe("readProgramAccount", () => {
  it("serves the saved copy offline without calling the network", async () => {
    const { network, reader } = setUp(accountOwnedBy(programId, "v1"));
    await read(reader);

    network.offline = true;

    assert.equal(await read(reader), "v1");
    assert.equal(network.calls, 1);
  });

  it("falls back to the saved copy when the request fails or hangs", async () => {
    const { network, reader } = setUp(accountOwnedBy(programId, "v1"));
    await read(reader);

    network.fail = true;
    assert.equal(await read(reader), "v1");
    network.fail = false;
    network.hang = true;
    assert.equal(await read(reader), "v1");
  });

  it("says when there is neither network nor a saved copy", async () => {
    const { network, reader } = setUp(null);
    network.offline = true;

    await assert.rejects(read(reader), AccountUnavailableError);
  });

  it("still returns fresh data when the browser cannot save it", async () => {
    const { reader } = setUp(accountOwnedBy(programId, "v1"));
    reader.store.setItem = () => {
      throw new Error("quota exceeded");
    };

    assert.equal(await read(reader), "v1");
  });

  it("does not remember that an account was missing", async () => {
    const { network, reader } = setUp(null);
    await read(reader);

    network.offline = true;

    await assert.rejects(read(reader), AccountUnavailableError);
  });

  it("keeps a seen account when a lagging node says it is missing", async () => {
    const { network, reader } = setUp(accountOwnedBy(programId, "v1"));
    await read(reader);

    network.info = null;

    assert.equal(await read(reader), "v1");
  });

  it("saves a new account once it shows up", async () => {
    const { network, reader } = setUp(null);
    const appear = setTimeout(
      () => (network.info = accountOwnedBy(programId, "new")),
      10,
    );

    await waitForAccount(reader, address, { attempts: 20, delayMs: 5 });
    clearTimeout(appear);
    network.offline = true;

    assert.equal(await read(reader), "new");
  });

  it("treats a missing or foreign-owned account as not found", async () => {
    const missing = setUp(null);
    const foreign = setUp(accountOwnedBy(Keypair.generate().publicKey, "x"));

    assert.equal(await read(missing.reader), null);
    assert.equal(await read(foreign.reader), null);
  });
});

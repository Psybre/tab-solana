import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { buildFilesIn } from "./offline-ready";

describe("buildFilesIn", () => {
  it("keeps only this site's build files", () => {
    const origin = "https://tab.test";
    const urls = [
      `${origin}/_next/static/chunks/a.js`,
      `${origin}/_next/static/media/font.woff2?dpl=1`,
      `${origin}/favicon.ico`,
      `${origin}/stall`,
      "https://api.devnet.solana.com/",
      "https://fonts.gstatic.com/_next/static/x.woff2",
    ];

    assert.deepEqual(buildFilesIn(urls, origin), urls.slice(0, 2));
  });
});

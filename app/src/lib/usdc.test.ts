import { U64_MAX } from "@tab/sdk";
import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { formatUsdc, parseUsdc } from "./usdc";

describe("formatUsdc", () => {
  it("keeps whole amounts short and shows at least cents otherwise", () => {
    assert.equal(formatUsdc(8_000_000n), "8");
    assert.equal(formatUsdc(11_400_000n), "11.40");
    assert.equal(formatUsdc(1n), "0.000001");
    assert.equal(formatUsdc(0n), "0");
  });
});

describe("parseUsdc", () => {
  it("reads dot or comma decimals", () => {
    assert.equal(parseUsdc("8"), 8_000_000n);
    assert.equal(parseUsdc(" 12,5 "), 12_500_000n);
    assert.equal(parseUsdc("0.000001"), 1n);
  });

  it("rejects anything that is not a positive u64 amount", () => {
    const invalid = ["", "0", "-1", "1.0000001", "1e3", "abc", "1.", ".5"];
    for (const text of invalid) {
      assert.equal(parseUsdc(text), null, text);
    }
    assert.equal(parseUsdc(`${U64_MAX}`), null);
  });

  it("rejects a comma that could be a thousands separator", () => {
    for (const text of ["1,000", "12,500", "1,000.50"]) {
      assert.equal(parseUsdc(text), null, text);
    }
  });
});

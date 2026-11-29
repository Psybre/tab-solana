import { describe, expect, it } from "vitest";
import { decodeFirst, decodeRegions } from "./qr-image-decode";

describe("decodeRegions", () => {
  it("shrinks a large phone photo, starting at 1280px, keeping its shape", () => {
    const [first, ...rest] = decodeRegions(4032, 3024);
    expect(first).toEqual({
      x: 0,
      y: 0,
      width: 4032,
      height: 3024,
      downScaledWidth: 1280,
      downScaledHeight: 960,
    });
    expect(rest.map((r) => Math.max(r.downScaledWidth, r.downScaledHeight))).toEqual([
      800, 1920, 560, 1280,
    ]);
  });

  it("never enlarges a small image and drops duplicate sizes", () => {
    const regions = decodeRegions(600, 400);
    const whole = regions.filter((r) => r.width === 600);
    expect(whole.map((r) => r.downScaledWidth)).toEqual([600, 560]);
    expect(regions.every((r) => r.downScaledWidth <= r.width)).toBe(true);
  });

  it("ends with a centre crop", () => {
    const last = decodeRegions(1000, 1000).at(-1);
    expect(last).toMatchObject({ x: 200, y: 200, width: 600, height: 600 });
  });

  it("returns nothing for an empty image", () => {
    expect(decodeRegions(0, 100)).toEqual([]);
  });
});

describe("decodeFirst", () => {
  it("returns the first code read, skipping sizes that fail", async () => {
    const regions = decodeRegions(4032, 3024);
    const tried: number[] = [];
    const data = await decodeFirst(regions, async (region) => {
      tried.push(region.downScaledWidth);
      if (tried.length < 2) {
        throw new Error("No QR code found");
      }
      return "tab:voucher";
    });
    expect(data).toBe("tab:voucher");
    expect(tried).toHaveLength(2);
  });

  it("throws when no size reads a code", async () => {
    await expect(
      decodeFirst(decodeRegions(100, 100), async () => {
        throw new Error("No QR code found");
      }),
    ).rejects.toThrow(/No QR code/);
  });
});

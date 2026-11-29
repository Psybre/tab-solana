import { describe, expect, it } from "vitest";
import {
  checkSpendGuard,
  DEFAULT_SPEND_GUARD,
  parseSpendGuard,
  type SpendGuardConfig,
} from "./spend-guard";

const USDC = (n: number) => BigInt(Math.round(n * 1_000_000));

describe("checkSpendGuard", () => {
  it("allows everything when disabled", () => {
    const config: SpendGuardConfig = {
      enabled: false,
      reserveFloor: USDC(50),
      maxPerStall: USDC(5),
      maxPerOrder: USDC(5),
    };
    expect(
      checkSpendGuard(config, {
        amount: USDC(20),
        available: USDC(25),
        stallCumulativeBefore: USDC(10),
        stallName: "Bar Central",
      }),
    ).toBeNull();
  });

  it("blocks when payment dips below the protected reserve floor", () => {
    const config: SpendGuardConfig = {
      enabled: true,
      reserveFloor: USDC(10),
      maxPerStall: null,
      maxPerOrder: null,
    };
    const violation = checkSpendGuard(config, {
      amount: USDC(18),
      available: USDC(25),
      stallCumulativeBefore: 0n,
      stallName: "Bar Central",
    });
    expect(violation?.rule).toBe("reserve");
    expect(violation?.message).toContain("10 USDC");
  });

  it("blocks when cumulative spend at a single stall exceeds maxPerStall", () => {
    const config: SpendGuardConfig = {
      enabled: true,
      reserveFloor: null,
      maxPerStall: USDC(25),
      maxPerOrder: null,
    };
    const violation = checkSpendGuard(config, {
      amount: USDC(10),
      available: USDC(40),
      stallCumulativeBefore: USDC(20),
      stallName: "Bar Central",
    });
    expect(violation?.rule).toBe("stall_cap");
    expect(violation?.message).toContain("Bar Central");
  });

  it("blocks when a single order exceeds maxPerOrder", () => {
    const config: SpendGuardConfig = {
      enabled: true,
      reserveFloor: null,
      maxPerStall: null,
      maxPerOrder: USDC(15),
    };
    const violation = checkSpendGuard(config, {
      amount: USDC(16),
      available: USDC(50),
      stallCumulativeBefore: 0n,
      stallName: "Tacos Lupita",
    });
    expect(violation?.rule).toBe("order_cap");
  });

  it("allows payment when all configured limits are respected", () => {
    const config: SpendGuardConfig = {
      enabled: true,
      reserveFloor: USDC(10),
      maxPerStall: USDC(25),
      maxPerOrder: USDC(15),
    };
    expect(
      checkSpendGuard(config, {
        amount: USDC(10),
        available: USDC(30),
        stallCumulativeBefore: USDC(10),
        stallName: "Tacos Lupita",
      }),
    ).toBeNull();
  });
});

describe("parseSpendGuard", () => {
  it("falls back to defaults on invalid JSON and parses bigint strings", () => {
    expect(parseSpendGuard(null)).toEqual(DEFAULT_SPEND_GUARD);
    expect(parseSpendGuard("{bad")).toEqual(DEFAULT_SPEND_GUARD);
    expect(
      parseSpendGuard(
        JSON.stringify({
          enabled: true,
          reserveFloor: "10000000",
          maxPerStall: "25000000",
          maxPerOrder: null,
        }),
      ),
    ).toEqual({
      enabled: true,
      reserveFloor: 10_000_000n,
      maxPerStall: 25_000_000n,
      maxPerOrder: null,
    });
  });
});

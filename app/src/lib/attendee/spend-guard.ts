import { formatUsdc } from "../usdc";

export interface SpendGuardConfig {
  enabled: boolean;
  /** Minimum USDC (base units) kept untouched, e.g. for ride home. */
  reserveFloor: bigint | null;
  /** Maximum cumulative USDC (base units) allowed at any single stall. */
  maxPerStall: bigint | null;
  /** Maximum USDC (base units) allowed in a single order. */
  maxPerOrder: bigint | null;
}

export const DEFAULT_SPEND_GUARD: SpendGuardConfig = {
  enabled: false,
  reserveFloor: null,
  maxPerStall: null,
  maxPerOrder: null,
};

export interface SpendGuardViolation {
  rule: "reserve" | "order_cap" | "stall_cap";
  message: string;
}

export interface SpendGuardCheckInput {
  amount: bigint;
  available: bigint;
  stallCumulativeBefore: bigint;
  stallName: string;
}

export function checkSpendGuard(
  config: SpendGuardConfig,
  input: SpendGuardCheckInput,
): SpendGuardViolation | null {
  if (!config.enabled) return null;

  if (config.maxPerOrder !== null && input.amount > config.maxPerOrder) {
    return {
      rule: "order_cap",
      message: `Spend Guard blocked: ${formatUsdc(input.amount)} USDC exceeds your ${formatUsdc(config.maxPerOrder)} USDC max per order.`,
    };
  }

  if (
    config.maxPerStall !== null &&
    input.stallCumulativeBefore + input.amount > config.maxPerStall
  ) {
    const nextTotal = input.stallCumulativeBefore + input.amount;
    return {
      rule: "stall_cap",
      message: `Spend Guard blocked: total at ${input.stallName} would reach ${formatUsdc(nextTotal)} USDC (limit: ${formatUsdc(config.maxPerStall)} USDC per stall).`,
    };
  }

  if (
    config.reserveFloor !== null &&
    input.available - input.amount < config.reserveFloor
  ) {
    const after =
      input.available > input.amount ? input.available - input.amount : 0n;
    return {
      rule: "reserve",
      message: `Spend Guard blocked: paying ${formatUsdc(input.amount)} USDC leaves ${formatUsdc(after)} USDC, below your ${formatUsdc(config.reserveFloor)} USDC protected reserve.`,
    };
  }

  return null;
}

function storageKey(tabAddress: string): string {
  return `tab.spendGuard.v1.${tabAddress}`;
}

function parseBigIntField(raw: unknown): bigint | null {
  if (typeof raw !== "string" || !/^\d+$/.test(raw)) return null;
  const val = BigInt(raw);
  return val > 0n ? val : null;
}

export function parseSpendGuard(raw: string | null): SpendGuardConfig {
  if (!raw) return DEFAULT_SPEND_GUARD;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return DEFAULT_SPEND_GUARD;
    return {
      enabled: Boolean(parsed.enabled),
      reserveFloor: parseBigIntField(parsed.reserveFloor),
      maxPerStall: parseBigIntField(parsed.maxPerStall),
      maxPerOrder: parseBigIntField(parsed.maxPerOrder),
    };
  } catch {
    return DEFAULT_SPEND_GUARD;
  }
}

export function loadSpendGuard(tabAddress: string): SpendGuardConfig {
  if (typeof window === "undefined") return DEFAULT_SPEND_GUARD;
  try {
    return parseSpendGuard(window.localStorage.getItem(storageKey(tabAddress)));
  } catch {
    return DEFAULT_SPEND_GUARD;
  }
}

export function saveSpendGuard(
  tabAddress: string,
  config: SpendGuardConfig,
): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      storageKey(tabAddress),
      JSON.stringify({
        enabled: config.enabled,
        reserveFloor: config.reserveFloor?.toString() ?? null,
        maxPerStall: config.maxPerStall?.toString() ?? null,
        maxPerOrder: config.maxPerOrder?.toString() ?? null,
      }),
    );
  } catch {
    // Ignore storage quota errors.
  }
}

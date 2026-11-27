import { U64_MAX } from "@tab/sdk";

const DECIMALS = 6;
const BASE_UNITS_PER_USDC = 10n ** BigInt(DECIMALS);
const MIN_SHOWN_DECIMALS = 2;
// A comma takes at most two decimals: "1,000" may well mean one thousand.
const AMOUNT_PATTERN = new RegExp(
  `^(\\d+)(?:\\.(\\d{1,${DECIMALS}})|,(\\d{1,2}))?$`,
);

/** Formats base units for people: `8`, `11.40`, `0.000001`. */
export function formatUsdc(baseUnits: bigint): string {
  const whole = baseUnits / BASE_UNITS_PER_USDC;
  const remainder = baseUnits % BASE_UNITS_PER_USDC;
  if (remainder === 0n) {
    return whole.toString();
  }

  const fraction = remainder
    .toString()
    .padStart(DECIMALS, "0")
    .replace(/0+$/, "")
    .padEnd(MIN_SHOWN_DECIMALS, "0");
  return `${whole}.${fraction}`;
}

/**
 * Parses an amount typed by a person (dot or comma decimals) into base units.
 * Returns `null` unless it is a positive amount that fits in a u64.
 */
export function parseUsdc(text: string): bigint | null {
  const match = AMOUNT_PATTERN.exec(text.trim());
  if (!match) {
    return null;
  }

  const [, whole, dotDecimals, commaDecimals] = match;
  const fraction = dotDecimals ?? commaDecimals ?? "";
  const baseUnits =
    BigInt(whole) * BASE_UNITS_PER_USDC +
    BigInt(fraction.padEnd(DECIMALS, "0"));
  return baseUnits > 0n && baseUnits <= U64_MAX ? baseUnits : null;
}

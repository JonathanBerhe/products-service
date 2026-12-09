import { MAX_PRICE_CENTS } from '../../domain/models/money.js';

/** A price in the API: at most 10 integer digits and 2 decimals, never negative. */
const DECIMAL_PRICE = /^\d{1,10}(\.\d{1,2})?$/;

/**
 * Converts an API decimal (a JSON number) to integer cents through its text, never through float
 * arithmetic: `4.35 * 100` is 434.99999999999994, while the text "4.35" gives 435.
 * Returns undefined for anything that is not a valid price, so the validator can refuse it.
 */
export function parseCents(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  // String() gives the shortest text that reads back as the same number, for example "4.35".
  const text = String(value);
  if (!DECIMAL_PRICE.test(text)) return undefined;
  const [units = '', fraction = ''] = text.split('.');
  return Number(units) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Like {@link parseCents}, for a value that the validator already accepted. */
export function decimalToCents(value: number): number {
  const cents = parseCents(value);
  if (cents === undefined) throw new RangeError(`${value} is not a valid price`);
  return cents;
}

/**
 * Converts integer cents to the decimal of the API, for example 435 to 4.35. The digits come from
 * integer arithmetic. Only the final JSON number is a float.
 */
export function centsToDecimal(cents: number): number {
  const fraction = cents % 100;
  const units = (cents - fraction) / 100;
  return Number(`${units}.${String(fraction).padStart(2, '0')}`);
}

/** Largest price in the API: 9999999999.99. */
export const MAX_PRICE = centsToDecimal(MAX_PRICE_CENTS);

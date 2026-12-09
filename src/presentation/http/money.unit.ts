import { describe, expect, it } from 'vitest';
import { centsToDecimal, decimalToCents, MAX_PRICE, parseCents } from './money.js';

describe('parseCents', () => {
  it.each([
    [24.99, 2499],
    [24.9, 2490],
    [24, 2400],
    [0, 0],
    // Float arithmetic gets these wrong: 4.35 * 100 is 434.99999999999994, 0.29 * 100 is 28.999999999999996.
    [4.35, 435],
    [0.29, 29],
    [9999999999.99, 999_999_999_999],
  ])('converts %j to %j cents', (input, expected) => {
    expect(parseCents(input)).toBe(expected);
  });

  it.each([
    19.999, // three decimals: refused, not rounded
    0.1 + 0.2, // 0.30000000000000004
    -1,
    10_000_000_000, // 11 integer digits
    1e21,
    Number.NaN,
    '24.99',
    null,
  ])('refuses %j', (input) => {
    expect(parseCents(input)).toBeUndefined();
  });
});

describe('decimalToCents', () => {
  it('throws for a value that is not a price', () => {
    expect(() => decimalToCents(1.234)).toThrow(RangeError);
  });
});

describe('centsToDecimal', () => {
  it.each([
    [2499, 24.99],
    [2490, 24.9],
    [5, 0.05],
    [0, 0],
    [435, 4.35],
  ])('converts %j cents to %j', (cents, expected) => {
    expect(centsToDecimal(cents)).toBe(expected);
  });

  it('converts the largest price both ways', () => {
    expect(MAX_PRICE).toBe(9999999999.99);
    expect(parseCents(MAX_PRICE)).toBe(999_999_999_999);
  });
});

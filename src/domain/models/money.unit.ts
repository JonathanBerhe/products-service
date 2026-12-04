import { describe, expect, it } from 'vitest';
import { toMoneyString } from './money.js';

describe('toMoneyString', () => {
  it.each([
    [24.9, '24.90'],
    [24, '24.00'],
    [0, '0.00'],
    ['19.9', '19.90'],
    ['  7.5 ', '7.50'],
    ['007.25', '7.25'],
    ['9999999999.99', '9999999999.99'],
  ])('normalizes %j to %j', (input, expected) => {
    expect(toMoneyString(input)).toBe(expected);
  });

  it.each([
    19.999, // three decimals: rejected, not rounded
    -1,
    '1e3',
    '12,50',
    '',
    '10000000000.00', // 11 integer digits overflow DECIMAL(12,2)
    Number.NaN,
    null,
  ])('returns invalid value %j unchanged, for the validator to reject', (input) => {
    expect(toMoneyString(input)).toBe(input);
  });
});

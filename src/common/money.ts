/**
 * Money is a decimal string with at most 2 fractional digits, matching the DECIMAL(12,2) column:
 * up to 10 integer digits. Strings keep the exact value end to end. A binary float such as
 * 0.1 + 0.2 cannot represent most prices exactly.
 */
export const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;
export const MAX_PRICE = '9999999999.99';

/**
 * Normalizes a JSON number or numeric string to the canonical form ("19.9" becomes "19.90").
 * Values that are not valid money come back unchanged, so the validator can reject them with a
 * clear message instead of silently rounding them.
 */
export function toMoneyString(value: unknown): unknown {
  let text: string;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return value;
    text = String(value);
  } else if (typeof value === 'string') {
    text = value.trim();
  } else {
    return value;
  }

  if (!MONEY_PATTERN.test(text)) return value;
  const [integer, fraction = ''] = text.split('.');
  return `${BigInt(integer).toString()}.${fraction.padEnd(2, '0')}`;
}

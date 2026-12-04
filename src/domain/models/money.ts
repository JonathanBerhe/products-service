/**
 * Money is a decimal string that fits DECIMAL(12,2): up to 10 integer and 2 fraction digits.
 * A string keeps the exact value. A binary float cannot (ADR 0009).
 */
export const MONEY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;
export const MAX_PRICE = '9999999999.99';

/**
 * Normalizes a number or numeric string to canonical money ("19.9" becomes "19.90").
 * It returns invalid values unchanged, so that the validator rejects them instead of rounding.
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

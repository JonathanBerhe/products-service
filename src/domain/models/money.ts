/**
 * Money is an integer number of cents inside the service: in the database, the domain and the
 * services. Only the API uses decimals, and the presentation layer converts them exactly (ADR 0002).
 */

/** Largest price, 9,999,999,999.99, in cents. It fits a JavaScript safe integer. */
export const MAX_PRICE_CENTS = 999_999_999_999;

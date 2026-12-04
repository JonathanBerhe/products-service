/**
 * The HTTP layer maps each kind to a status: `not_found` 404, `conflict` 409 (clashes with the
 * current state), `rule_violation` 422 (a valid request that breaks a business rule).
 */
export type DomainErrorKind = 'not_found' | 'conflict' | 'rule_violation';

/** Base class for expected business errors. All other errors are unexpected (500). */
export abstract class DomainError extends Error {
  /** Stable error code for clients, for example `PRODUCT_NOT_FOUND`. */
  abstract readonly code: string;
  abstract readonly kind: DomainErrorKind;

  /** Extra members of the problem details response, for example `{ availableStock: 3 }`. */
  readonly details: Readonly<Record<string, unknown>>;

  protected constructor(message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

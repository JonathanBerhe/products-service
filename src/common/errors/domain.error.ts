/**
 * What kind of rule a domain error breaks. The HTTP layer maps each kind to a status code, so
 * the domain stays free of HTTP details:
 * - `not_found`: the resource does not exist (404)
 * - `conflict`: the request conflicts with the current state of the resource (409)
 * - `rule_violation`: the request is well formed but breaks a business rule (422)
 */
export type DomainErrorKind = 'not_found' | 'conflict' | 'rule_violation';

/** Base class for expected business errors. Anything else is an unexpected (500) error. */
export abstract class DomainError extends Error {
  /** Stable, machine-readable error code, for example `PRODUCT_NOT_FOUND`. */
  abstract readonly code: string;
  abstract readonly kind: DomainErrorKind;

  /** Extra members added to the problem details response, for example `{ availableStock: 3 }`. */
  readonly details: Readonly<Record<string, unknown>>;

  protected constructor(message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

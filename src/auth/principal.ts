/** OAuth 2.0 scopes this service understands. */
export const Scope = {
  ProductsRead: 'products:read',
  ProductsWrite: 'products:write',
} as const;
export type Scope = (typeof Scope)[keyof typeof Scope];

/**
 * The caller of a request, built from a verified access token. This service has no user table:
 * the identity provider owns users, and the token says what the caller may do.
 */
export interface Principal {
  /** `sub` claim: the user or service account. */
  readonly subject: string;
  readonly scopes: ReadonlySet<string>;
  /** `client_id` or `azp` claim: the application that obtained the token. */
  readonly clientId?: string;
}

/**
 * Reads scopes from the `scope` claim (space-separated, RFC 8693 and RFC 9068) or from an `scp`
 * array, which some identity providers use instead.
 */
export function parseScopes(scope: unknown, scp?: unknown): Set<string> {
  const values: unknown[] = [];
  if (typeof scope === 'string') values.push(...scope.split(' '));
  if (Array.isArray(scope)) values.push(...(scope as unknown[]));
  if (Array.isArray(scp)) values.push(...(scp as unknown[]));
  return new Set(values.filter((v): v is string => typeof v === 'string' && v.length > 0));
}

export const hasScope = (principal: Principal | null, scope: Scope): boolean =>
  principal?.scopes.has(scope) === true;

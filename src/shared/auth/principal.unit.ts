import { describe, expect, it } from 'vitest';
import { hasScope, parseScopes, Scope } from './principal.js';

describe('parseScopes', () => {
  it('reads the space-separated scope claim and the scp array', () => {
    expect(parseScopes('a b  c', ['d', 42])).toEqual(new Set(['a', 'b', 'c', 'd']));
    expect(parseScopes(['x', 'y'])).toEqual(new Set(['x', 'y']));
    expect(parseScopes(undefined)).toEqual(new Set());
  });
});

describe('hasScope', () => {
  it('checks a scope on a principal or a guest', () => {
    const principal = { subject: 's', scopes: new Set([Scope.ProductsRead]) };
    expect(hasScope(principal, Scope.ProductsRead)).toBe(true);
    expect(hasScope(principal, Scope.ProductsWrite)).toBe(false);
    expect(hasScope(null, Scope.ProductsRead)).toBe(false);
  });
});

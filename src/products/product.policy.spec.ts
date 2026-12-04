import { describe, expect, it } from 'vitest';
import type { Principal } from '../auth/principal.js';
import { ProductPolicy } from './product.policy.js';

const principal = (...scopes: string[]): Principal => ({ subject: 'u1', scopes: new Set(scopes) });

describe('ProductPolicy', () => {
  const policy = new ProductPolicy();

  it.each([
    ['read', 'products:read', true],
    ['read', 'products:write', false],
    ['write', 'products:write', true],
    ['write', 'products:read', false],
  ] as const)('%s with scope %s is %s', (ability, scope, allowed) => {
    expect(policy[ability](principal(scope))).toBe(allowed);
  });

  it('denies guests', () => {
    expect(policy.read(null)).toBe(false);
    expect(policy.write(null)).toBe(false);
  });
});

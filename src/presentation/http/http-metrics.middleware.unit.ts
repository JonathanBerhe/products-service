import type { Request } from 'express';
import { describe, expect, it } from 'vitest';
import { routeLabel } from './http-metrics.middleware.js';

describe('routeLabel', () => {
  // The integration tests cover matched routes. Only this test reaches an unmatched request.
  it('labels requests that matched no route', () => {
    expect(routeLabel({ baseUrl: '' } as Request)).toBe('unmatched');
  });
});

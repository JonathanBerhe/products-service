import { describe, expect, it } from 'vitest';
import { buildPageMeta, toOffset } from './pagination.js';

describe('pagination', () => {
  it('computes the offset from page and limit', () => {
    expect(toOffset({ page: 1, limit: 20 })).toBe(0);
    expect(toOffset({ page: 3, limit: 20 })).toBe(40);
  });

  it('builds metadata for a middle page', () => {
    expect(buildPageMeta({ page: 2, limit: 10, totalItems: 25 })).toEqual({
      page: 2,
      limit: 10,
      totalItems: 25,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });

  it('builds metadata for the last page', () => {
    expect(buildPageMeta({ page: 3, limit: 10, totalItems: 25 })).toMatchObject({
      totalPages: 3,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });

  it('builds metadata for an empty result', () => {
    expect(buildPageMeta({ page: 1, limit: 10, totalItems: 0 })).toMatchObject({
      totalPages: 0,
      hasNextPage: false,
      hasPreviousPage: false,
    });
  });

  it('reports a previous page when the requested page is past the end', () => {
    expect(buildPageMeta({ page: 5, limit: 10, totalItems: 25 })).toMatchObject({
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });
});

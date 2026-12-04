import type { ArgumentMetadata } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import type { FieldError } from '../../common/errors/problem-details.js';
import { RequestValidationException } from '../../common/validation/request-validation.exception.js';
import { createValidationPipe } from '../../common/validation/validation.pipe.js';
import { CreateProductDto } from './create-product.dto.js';
import { ListProductsQueryDto } from './list-products.query.js';
import { ProductIdParams } from './product-id.params.js';
import { UpdateStockDto } from './update-stock.dto.js';

// Run the DTOs through the application's real pipe, with its exact options.
const pipe = createValidationPipe();

async function transform<T>(
  metatype: new () => T,
  value: unknown,
  type: ArgumentMetadata['type'] = 'body',
): Promise<T> {
  return (await pipe.transform(value, { type, metatype, data: undefined })) as T;
}

async function fieldErrors(
  metatype: new () => unknown,
  value: unknown,
  type: ArgumentMetadata['type'] = 'body',
): Promise<FieldError[]> {
  try {
    await transform(metatype, value, type);
  } catch (error) {
    if (error instanceof RequestValidationException) return error.fieldErrors;
    throw error;
  }
  throw new Error('expected a validation error');
}

const validProduct = { productToken: 'MS-WL-002', name: 'Wireless Mouse', price: 24.9, stock: 340 };

describe('CreateProductDto', () => {
  it('accepts a valid body and normalizes it', async () => {
    const dto = await transform(CreateProductDto, { ...validProduct, name: '  Wireless Mouse  ' });
    expect(dto).toBeInstanceOf(CreateProductDto);
    expect(dto).toEqual({
      productToken: 'MS-WL-002',
      name: 'Wireless Mouse',
      price: '24.90',
      stock: 340,
    });
  });

  it('accepts the price as a decimal string', async () => {
    const dto = await transform(CreateProductDto, { ...validProduct, price: '1999' });
    expect(dto.price).toBe('1999.00');
  });

  it('reports one message per invalid field', async () => {
    await expect(fieldErrors(CreateProductDto, {})).resolves.toEqual([
      { field: 'productToken', message: 'productToken should not be null or undefined' },
      { field: 'name', message: 'name should not be null or undefined' },
      { field: 'price', message: 'price should not be null or undefined' },
      { field: 'stock', message: 'stock should not be null or undefined' },
    ]);
  });

  it.each([
    [
      { productToken: 'has space' },
      'productToken',
      'productToken can contain only letters, digits, "-" and "_"',
    ],
    [
      { productToken: 'x'.repeat(65) },
      'productToken',
      'productToken must be shorter than or equal to 64 characters',
    ],
    [{ productToken: 42 }, 'productToken', 'productToken must be a string'],
    [{ name: '   ' }, 'name', 'name must be longer than or equal to 1 characters'],
    [{ name: 'bad\u0000name' }, 'name', 'name cannot contain control characters'],
    [{ price: 19.999 }, 'price', expect.stringContaining('at most 2 decimal places')],
    [{ price: -1 }, 'price', expect.stringContaining('>= 0')],
    [{ price: '12,50' }, 'price', expect.stringContaining('decimal')],
    [{ stock: -1 }, 'stock', 'stock must not be less than 0'],
    [{ stock: 1.5 }, 'stock', 'stock must be an integer number'],
    [{ stock: '10' }, 'stock', 'stock must be an integer number'],
    [{ stock: 2_147_483_648 }, 'stock', 'stock must not be greater than 2147483647'],
  ])('rejects %j', async (override, field, message) => {
    await expect(fieldErrors(CreateProductDto, { ...validProduct, ...override })).resolves.toEqual([
      { field, message },
    ]);
  });

  it('rejects unknown fields instead of ignoring them', async () => {
    await expect(fieldErrors(CreateProductDto, { ...validProduct, id: 7 })).resolves.toEqual([
      { field: 'id', message: 'property id should not exist' },
    ]);
  });
});

describe('UpdateStockDto', () => {
  it.each([{ stock: 0 }, { stock: 25 }, { delta: -3 }, { delta: 10 }])(
    'accepts %j',
    async (body) => {
      await expect(transform(UpdateStockDto, body)).resolves.toEqual(body);
    },
  );

  it.each([
    [{}, 'stock', 'send either "stock" (absolute value) or "delta" (relative change)'],
    [{ stock: 1, delta: 1 }, 'stock', 'stock and delta cannot be sent together'],
    [{ stock: -1 }, 'stock', 'stock must not be less than 0'],
    [{ delta: 0 }, 'delta', 'delta cannot be 0'],
    [{ delta: 1.5 }, 'delta', 'delta must be an integer number'],
    [{ delta: '-1' }, 'delta', 'delta must be an integer number'],
  ])('rejects %j', async (body, field, message) => {
    await expect(fieldErrors(UpdateStockDto, body)).resolves.toEqual([{ field, message }]);
  });
});

describe('ListProductsQueryDto', () => {
  it('applies defaults', async () => {
    await expect(transform(ListProductsQueryDto, {}, 'query')).resolves.toEqual({
      page: 1,
      limit: 20,
      sortBy: 'createdAt',
      order: 'desc',
    });
  });

  it('converts query strings to numbers', async () => {
    const query = await transform(
      ListProductsQueryDto,
      { page: '3', limit: '50', sortBy: 'price', order: 'asc', productToken: 'MS-WL-002' },
      'query',
    );
    expect(query).toEqual({
      page: 3,
      limit: 50,
      sortBy: 'price',
      order: 'asc',
      productToken: 'MS-WL-002',
    });
  });

  it.each([
    [{ page: '0' }, 'page', 'page must not be less than 1'],
    [{ page: 'two' }, 'page', 'page must be an integer number'],
    [{ limit: '101' }, 'limit', 'limit must not be greater than 100'],
    [{ sortBy: 'stock' }, 'sortBy', expect.stringContaining('sortBy must be one of')],
    [{ order: 'up' }, 'order', expect.stringContaining('order must be one of')],
    [{ unknown: '1' }, 'unknown', 'property unknown should not exist'],
  ])('rejects %j', async (query, field, message) => {
    await expect(fieldErrors(ListProductsQueryDto, query, 'query')).resolves.toEqual([
      { field, message },
    ]);
  });
});

describe('ProductIdParams', () => {
  it('converts the id to a number', async () => {
    await expect(transform(ProductIdParams, { id: '42' }, 'param')).resolves.toEqual({ id: 42 });
  });

  it.each(['abc', '0', '-1', '1.5'])('rejects id %j', async (id) => {
    await expect(fieldErrors(ProductIdParams, { id }, 'param')).resolves.toEqual([
      { field: 'id', message: 'id must be a positive integer' },
    ]);
  });
});

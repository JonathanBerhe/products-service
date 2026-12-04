import { Test } from '@nestjs/testing';
import type { Response } from 'express';
import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest';
import { ListProductsQueryDto } from './dto/list-products.query.js';
import { UpdateStockDto } from './dto/update-stock.dto.js';
import type { ProductRecord } from './product.model.js';
import { ProductsController } from './products.controller.js';
import { ProductsService } from './products.service.js';

const record: ProductRecord = {
  id: 42,
  productToken: 'MS-WL-002',
  name: 'Wireless Mouse',
  price: '24.99',
  stock: 340,
  createdAt: new Date('2026-12-04T10:00:00.000Z'),
  updatedAt: new Date('2026-12-04T10:05:00.000Z'),
};

const expectedDto = {
  id: 42,
  productToken: 'MS-WL-002',
  name: 'Wireless Mouse',
  price: '24.99',
  stock: 340,
  createdAt: '2026-12-04T10:00:00.000Z',
  updatedAt: '2026-12-04T10:05:00.000Z',
};

describe('ProductsController', () => {
  let controller: ProductsController;
  let service: Mocked<ProductsService>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ProductsController],
      providers: [
        {
          provide: ProductsService,
          useValue: {
            create: vi.fn(),
            list: vi.fn(),
            getById: vi.fn(),
            updateStock: vi.fn(),
            remove: vi.fn(),
          },
        },
      ],
    }).compile();
    controller = moduleRef.get(ProductsController);
    service = moduleRef.get(ProductsService);
  });

  it('creates a product and sets the Location header', async () => {
    service.create.mockResolvedValue(record);
    const response = { location: vi.fn() } as unknown as Response;
    const body = { productToken: 'MS-WL-002', name: 'Wireless Mouse', price: '24.99', stock: 340 };

    await expect(controller.create(body, response)).resolves.toEqual(expectedDto);
    expect(response.location).toHaveBeenCalledWith('/api/v1/products/42');
  });

  it('wraps a page in data and meta', async () => {
    service.list.mockResolvedValue({ items: [record], totalItems: 21, page: 2, limit: 20 });
    const result = await controller.list(Object.assign(new ListProductsQueryDto(), { page: 2 }));
    expect(result.data).toEqual([expectedDto]);
    expect(result.meta).toEqual({
      page: 2,
      limit: 20,
      totalItems: 21,
      totalPages: 2,
      hasNextPage: false,
      hasPreviousPage: true,
    });
  });

  it('returns one product', async () => {
    service.getById.mockResolvedValue(record);
    await expect(controller.getById({ id: 42 })).resolves.toEqual(expectedDto);
  });

  it.each([
    [{ stock: 5 }, { kind: 'set', stock: 5 }],
    [{ delta: -2 }, { kind: 'adjust', delta: -2 }],
  ])('maps body %j to the stock change %j', async (body, change) => {
    service.updateStock.mockResolvedValue(record);
    await controller.updateStock({ id: 42 }, Object.assign(new UpdateStockDto(), body));
    expect(service.updateStock).toHaveBeenCalledWith(42, change);
  });

  it('deletes a product', async () => {
    service.remove.mockResolvedValue(undefined);
    await expect(controller.remove({ id: 42 })).resolves.toBeUndefined();
    expect(service.remove).toHaveBeenCalledWith(42);
  });
});

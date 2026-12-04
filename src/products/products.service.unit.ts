import { Test } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi, type Mocked } from 'vitest';
import {
  DuplicateProductTokenError,
  InsufficientStockError,
  ProductNotFoundError,
  StockLimitExceededError,
} from './product.errors.js';
import type { ProductRecord } from './product.model.js';
import { ProductsMetrics } from './products.metrics.js';
import { ProductsRepository } from './products.repository.js';
import { ProductsService } from './products.service.js';

const product = (overrides: Partial<ProductRecord> = {}): ProductRecord => ({
  id: 1,
  productToken: 'MS-WL-002',
  name: 'Wireless Mouse',
  price: '24.99',
  stock: 10,
  createdAt: new Date('2026-12-04T10:00:00.000Z'),
  updatedAt: new Date('2026-12-04T10:00:00.000Z'),
  ...overrides,
});

describe('ProductsService', () => {
  let service: ProductsService;
  let repository: Mocked<ProductsRepository>;
  let metrics: Mocked<ProductsMetrics>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        ProductsService,
        {
          provide: ProductsRepository,
          useValue: {
            create: vi.fn(),
            findById: vi.fn(),
            findPage: vi.fn(),
            setStock: vi.fn(),
            adjustStock: vi.fn(),
            delete: vi.fn(),
          },
        },
        {
          provide: ProductsMetrics,
          useValue: { recordCreated: vi.fn(), recordDeleted: vi.fn(), recordStockChange: vi.fn() },
        },
      ],
    }).compile();

    service = moduleRef.get(ProductsService);
    repository = moduleRef.get(ProductsRepository);
    metrics = moduleRef.get(ProductsMetrics);
  });

  describe('create', () => {
    const input = { productToken: 'MS-WL-002', name: 'Wireless Mouse', price: '24.99', stock: 10 };

    it('stores the product and counts it', async () => {
      repository.create.mockResolvedValue(product());
      await expect(service.create(input)).resolves.toEqual(product());
      expect(repository.create).toHaveBeenCalledWith(input);
      expect(metrics.recordCreated).toHaveBeenCalledOnce();
    });

    it('propagates a duplicate token without counting it', async () => {
      repository.create.mockRejectedValue(new DuplicateProductTokenError('MS-WL-002'));
      await expect(service.create(input)).rejects.toBeInstanceOf(DuplicateProductTokenError);
      expect(metrics.recordCreated).not.toHaveBeenCalled();
    });
  });

  it('lists one page', async () => {
    const page = { items: [product()], totalItems: 1, page: 1, limit: 20 };
    repository.findPage.mockResolvedValue(page);
    const query = { page: 1, limit: 20, sortBy: 'createdAt', order: 'desc' } as const;
    await expect(service.list(query)).resolves.toBe(page);
    expect(repository.findPage).toHaveBeenCalledWith(query);
  });

  describe('getById', () => {
    it('returns the product', async () => {
      repository.findById.mockResolvedValue(product());
      await expect(service.getById(1)).resolves.toEqual(product());
    });

    it('throws ProductNotFoundError for an unknown id', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.getById(9)).rejects.toThrow(new ProductNotFoundError(9));
    });
  });

  describe('updateStock with an absolute value', () => {
    it('sets the stock', async () => {
      repository.setStock.mockResolvedValue(product({ stock: 50 }));
      await expect(service.updateStock(1, { kind: 'set', stock: 50 })).resolves.toMatchObject({
        stock: 50,
      });
      expect(repository.setStock).toHaveBeenCalledWith(1, 50);
      expect(metrics.recordStockChange).toHaveBeenCalledWith('set', 'applied');
    });

    it('throws ProductNotFoundError for an unknown id', async () => {
      repository.setStock.mockResolvedValue(null);
      await expect(service.updateStock(9, { kind: 'set', stock: 1 })).rejects.toBeInstanceOf(
        ProductNotFoundError,
      );
    });
  });

  describe('updateStock with a delta', () => {
    it('returns the updated product', async () => {
      repository.adjustStock.mockResolvedValue({
        status: 'updated',
        product: product({ stock: 7 }),
      });
      await expect(service.updateStock(1, { kind: 'adjust', delta: -3 })).resolves.toMatchObject({
        stock: 7,
      });
      expect(repository.adjustStock).toHaveBeenCalledWith(1, -3);
      expect(metrics.recordStockChange).toHaveBeenCalledWith('adjust', 'applied');
    });

    it('throws ProductNotFoundError for an unknown id', async () => {
      repository.adjustStock.mockResolvedValue({ status: 'not_found' });
      await expect(service.updateStock(9, { kind: 'adjust', delta: 1 })).rejects.toBeInstanceOf(
        ProductNotFoundError,
      );
    });

    it('throws InsufficientStockError with the available stock', async () => {
      repository.adjustStock.mockResolvedValue({ status: 'insufficient_stock', currentStock: 2 });
      const error = await service
        .updateStock(1, { kind: 'adjust', delta: -5 })
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(InsufficientStockError);
      expect((error as InsufficientStockError).details).toEqual({
        availableStock: 2,
        requestedDelta: -5,
      });
      expect(metrics.recordStockChange).toHaveBeenCalledWith('adjust', 'insufficient_stock');
    });

    it('throws StockLimitExceededError above the maximum', async () => {
      repository.adjustStock.mockResolvedValue({
        status: 'limit_exceeded',
        currentStock: 2_147_483_000,
      });
      await expect(service.updateStock(1, { kind: 'adjust', delta: 1_000 })).rejects.toBeInstanceOf(
        StockLimitExceededError,
      );
      expect(metrics.recordStockChange).toHaveBeenCalledWith('adjust', 'limit_exceeded');
    });
  });

  describe('remove', () => {
    it('deletes the product and counts it', async () => {
      repository.delete.mockResolvedValue(true);
      await expect(service.remove(1)).resolves.toBeUndefined();
      expect(metrics.recordDeleted).toHaveBeenCalledOnce();
    });

    it('throws ProductNotFoundError when nothing was deleted', async () => {
      repository.delete.mockResolvedValue(false);
      await expect(service.remove(9)).rejects.toBeInstanceOf(ProductNotFoundError);
      expect(metrics.recordDeleted).not.toHaveBeenCalled();
    });
  });
});

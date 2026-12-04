import { DomainError } from '../common/errors/domain.error.js';

export class ProductNotFoundError extends DomainError {
  readonly code = 'PRODUCT_NOT_FOUND';
  readonly kind = 'not_found';

  constructor(readonly productId: number) {
    super(`Product ${productId} does not exist.`);
  }
}

export class DuplicateProductTokenError extends DomainError {
  readonly code = 'PRODUCT_TOKEN_TAKEN';
  readonly kind = 'conflict';

  constructor(readonly productToken: string) {
    super(`A product with productToken "${productToken}" already exists.`, { productToken });
  }
}

export class InsufficientStockError extends DomainError {
  readonly code = 'INSUFFICIENT_STOCK';
  readonly kind = 'conflict';

  constructor(productId: number, availableStock: number, requestedDelta: number) {
    super(
      `Product ${productId} has ${availableStock} item(s) in stock. A change of ${requestedDelta} would make the stock negative.`,
      { availableStock, requestedDelta },
    );
  }
}

export class StockLimitExceededError extends DomainError {
  readonly code = 'STOCK_LIMIT_EXCEEDED';
  readonly kind = 'rule_violation';

  constructor(productId: number, currentStock: number, requestedDelta: number, maxStock: number) {
    super(
      `Product ${productId} has ${currentStock} item(s) in stock. A change of ${requestedDelta} would exceed the maximum of ${maxStock}.`,
      { currentStock, requestedDelta, maxStock },
    );
  }
}

import { Policy } from '@nestjs/authorization';
import { hasScope, Scope, type Principal } from '../../../shared/auth/principal.js';

/**
 * Access rules for products. `@Can(ProductPolicy, 'read')` makes the global authorization guard
 * call `read(principal)` before the handler. The guard denies a route without a declaration.
 */
@Policy()
export class ProductPolicy {
  read(principal: Principal | null): boolean {
    return hasScope(principal, Scope.ProductsRead);
  }

  write(principal: Principal | null): boolean {
    return hasScope(principal, Scope.ProductsWrite);
  }
}

import { Policy } from '@nestjs/authorization';
import { hasScope, Scope, type Principal } from '../auth/principal.js';

/**
 * Who may do what with products. `@Can(ProductPolicy, 'read')` on a route makes the global
 * authorization guard call `read(principal)` before the handler runs. Routes without a
 * declaration are denied by default.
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

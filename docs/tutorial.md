# Tutorial: use the products API

This tutorial runs every operation of the products module against a local stack. Each response below is real output of the service. Only the ids and timestamps differ from run to run.

You can send the same requests from Swagger UI at http://localhost:3000/docs.

## 1. Start the stack

1. Install the dependencies and create the local configuration and keys.

   ```bash
   npm ci
   npm run setup
   ```

2. Start MySQL, run the migrations and start the API.

   ```bash
   npm run stack:up
   ```

3. Make sure that the service is ready.

   ```bash
   curl -s http://localhost:3000/health/ready
   ```

   ```json
   {
     "status": "ok",
     "info": { "database": { "responseTime": 2, "status": "up" } },
     "error": {},
     "details": { "database": { "responseTime": 2, "status": "up" } }
   }
   ```

## 2. Get access tokens

Every product route needs a bearer token. Reading needs the `products:read` scope, and writing needs `products:write`. Create two tokens: one with both scopes, and one that can only read.

```bash
TOKEN=$(npm run -s dev:token)
READ_TOKEN=$(npm run -s dev:token -- --scope products:read)
```

The `dev:token` script signs tokens with the local key pair. In production, the identity provider issues them.

## 3. Create a product

Send `productToken`, `name`, `price` and `stock`. The `productToken` is your unique business key, for example a SKU. The price is a JSON number with up to 2 decimal places.

```bash
curl -s -i -X POST http://localhost:3000/api/v1/products \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"productToken":"MS-WL-002","name":"Wireless Mouse","price":24.99,"stock":340}'
```

```http
HTTP/1.1 201 Created
Location: /api/v1/products/1
X-Request-Id: 0c10e4b6-4222-4098-80d4-3d1967997495
Content-Type: application/json; charset=utf-8

{
  "id": 1,
  "productToken": "MS-WL-002",
  "name": "Wireless Mouse",
  "price": 24.99,
  "stock": 340,
  "createdAt": "2026-12-04T11:32:25.607Z",
  "updatedAt": "2026-12-04T11:32:25.607Z"
}
```

The service stores the price as an integer number of cents (2499). It converts the JSON number through its decimal text, never with float arithmetic, and returns a JSON number again. A JSON number drops trailing zeros, so 89.90 comes back as 89.9.

Create two more products for the next steps:

```bash
curl -s -X POST http://localhost:3000/api/v1/products \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"productToken":"KB-MECH-001","name":"Mechanical Keyboard","price":89.90,"stock":120}'
curl -s -X POST http://localhost:3000/api/v1/products \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"productToken":"MN-27-4K","name":"27-inch 4K Monitor","price":329.00,"stock":45}'
```

## 4. List products

The list is paginated. This request asks for the first page of 2 items, the cheapest first.

```bash
curl -s "http://localhost:3000/api/v1/products?page=1&limit=2&sortBy=price&order=asc" \
  -H "Authorization: Bearer $READ_TOKEN"
```

```json
{
  "data": [
    {
      "id": 1,
      "productToken": "MS-WL-002",
      "name": "Wireless Mouse",
      "price": 24.99,
      "stock": 340,
      "createdAt": "2026-12-04T11:32:25.607Z",
      "updatedAt": "2026-12-04T11:32:25.607Z"
    },
    {
      "id": 2,
      "productToken": "KB-MECH-001",
      "name": "Mechanical Keyboard",
      "price": 89.9,
      "stock": 120,
      "createdAt": "2026-12-04T11:32:25.630Z",
      "updatedAt": "2026-12-04T11:32:25.630Z"
    }
  ],
  "meta": {
    "page": 1,
    "limit": 2,
    "totalItems": 3,
    "totalPages": 2,
    "hasNextPage": true,
    "hasPreviousPage": false
  }
}
```

Use `hasNextPage` to decide whether to ask for `page=2`. To find a product by its business key, add `productToken=MS-WL-002`.

## 5. Get one product

```bash
curl -s http://localhost:3000/api/v1/products/1 -H "Authorization: Bearer $READ_TOKEN"
```

```json
{
  "id": 1,
  "productToken": "MS-WL-002",
  "name": "Wireless Mouse",
  "price": 24.99,
  "stock": 340,
  "createdAt": "2026-12-04T11:32:25.607Z",
  "updatedAt": "2026-12-04T11:32:25.607Z"
}
```

## 6. Update the stock

The endpoint accepts exactly one of two fields:

- `delta`: add (positive) or remove (negative) units. The database applies it atomically. If several clients change the same product, for example when orders reserve units, use `delta`.
- `stock`: set an absolute level, for example after an inventory count.

Remove 3 units:

```bash
curl -s -X PATCH http://localhost:3000/api/v1/products/1/stock \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"delta":-3}'
```

```json
{
  "id": 1,
  "productToken": "MS-WL-002",
  "name": "Wireless Mouse",
  "price": 24.99,
  "stock": 337,
  "createdAt": "2026-12-04T11:32:25.607Z",
  "updatedAt": "2026-12-04T11:32:25.688Z"
}
```

Set the stock to 500:

```bash
curl -s -X PATCH http://localhost:3000/api/v1/products/1/stock \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"stock":500}'
```

```json
{
  "id": 1,
  "productToken": "MS-WL-002",
  "name": "Wireless Mouse",
  "price": 24.99,
  "stock": 500,
  "createdAt": "2026-12-04T11:32:25.607Z",
  "updatedAt": "2026-12-04T11:32:25.705Z"
}
```

If the stock after the change is less than zero, nothing changes and the service answers 409. The response says how many units are available, so the client can offer a smaller quantity.

```bash
curl -s -X PATCH http://localhost:3000/api/v1/products/3/stock \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"delta":-50}'
```

```http
HTTP/1.1 409 Conflict
Content-Type: application/problem+json; charset=utf-8

{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "detail": "Product 3 has 45 item(s) in stock. A change of -50 would make the stock negative.",
  "instance": "/api/v1/products/3/stock",
  "code": "INSUFFICIENT_STOCK",
  "requestId": "987c7b79-02ad-4029-9856-d8effa346d2c",
  "availableStock": 45,
  "requestedDelta": -50
}
```

## 7. Delete a product

```bash
curl -s -i -X DELETE http://localhost:3000/api/v1/products/2 -H "Authorization: Bearer $TOKEN"
```

```http
HTTP/1.1 204 No Content
```

A later read of the same id answers 404:

```json
{
  "type": "about:blank",
  "title": "Not Found",
  "status": 404,
  "detail": "Product 2 does not exist.",
  "instance": "/api/v1/products/2",
  "code": "PRODUCT_NOT_FOUND",
  "requestId": "34a98794-8e14-4258-bb2a-35fb4bf2a2af"
}
```

## 8. Handle errors

Every error is an RFC 9457 Problem Details document with the media type `application/problem+json`. Branch on `code`, which never changes. The `detail` text is for humans and can change. If you report a problem, quote `requestId`. The service logs carry the same id.

An invalid body gives one entry per invalid field in `errors`:

```bash
curl -s -X POST http://localhost:3000/api/v1/products \
  -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"productToken":"bad token","name":"","price":19.999,"stock":-1}'
```

```json
{
  "type": "about:blank",
  "title": "Bad Request",
  "status": 400,
  "detail": "The request contains invalid fields.",
  "instance": "/api/v1/products",
  "code": "VALIDATION_FAILED",
  "requestId": "d9e0b1dc-317d-4fd2-a099-76dbe9a7e690",
  "errors": [
    {
      "field": "productToken",
      "message": "productToken can contain only letters, digits, \"-\" and \"_\""
    },
    { "field": "name", "message": "name must be longer than or equal to 1 characters" },
    {
      "field": "price",
      "message": "price must be a number >= 0 with at most 2 decimal places, for example 24.99"
    },
    { "field": "stock", "message": "stock must not be less than 0" }
  ]
}
```

A price with 3 decimals is refused, never rounded. A price sent as a string is refused too. Unknown fields are refused too, so a typo never goes unnoticed.

A second product with the same `productToken` gives 409:

```json
{
  "type": "about:blank",
  "title": "Conflict",
  "status": 409,
  "detail": "A product with productToken \"MS-WL-002\" already exists.",
  "instance": "/api/v1/products",
  "code": "PRODUCT_TOKEN_TAKEN",
  "requestId": "2d578347-6897-40b1-9d37-59cdd16c422a",
  "productToken": "MS-WL-002"
}
```

A request without a token gives 401, with a `WWW-Authenticate` header as RFC 6750 describes:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer realm="products-service"
Content-Type: application/problem+json; charset=utf-8

{
  "type": "about:blank",
  "title": "Unauthorized",
  "status": 401,
  "detail": "Send an access token in the Authorization header: \"Bearer <token>\".",
  "instance": "/api/v1/products",
  "code": "MISSING_CREDENTIALS",
  "requestId": "0d7fcc66-b31b-4195-966c-5da918127576"
}
```

A read-only token on a write operation gives 403:

```json
{
  "type": "about:blank",
  "title": "Forbidden",
  "status": 403,
  "detail": "The access token does not have the scope this operation requires.",
  "instance": "/api/v1/products/1",
  "code": "FORBIDDEN",
  "requestId": "c3a2c921-d05a-43a3-a614-34713a6007af"
}
```

The [error catalog](errors.md) lists every code.

## 9. Use the module in another Nest application

`ProductsApplicationModule` exports `ProductsService`, so other modules of the same application can use it through dependency injection:

```typescript
import { Injectable, Module } from '@nestjs/common';
import { ProductsApplicationModule } from '../products/products-application.module.js';
import { ProductsService } from '../products/products.service.js';

@Injectable()
export class OrdersService {
  constructor(private readonly products: ProductsService) {}

  async reserve(productId: number, quantity: number) {
    // Throws InsufficientStockError (409) when the stock is too low. Nothing changes then.
    return this.products.updateStock(productId, { kind: 'adjust', delta: -quantity });
  }
}

@Module({
  imports: [ProductsApplicationModule],
  providers: [OrdersService],
})
export class OrdersModule {}
```

The example file sits in `src/application/orders/`. The module needs the database connection and the metrics registry of `CoreModule`, as in [src/app.module.ts](../src/app.module.ts).

## 10. Clean up

```bash
npm run stack:down
```

To also delete the database volume, run `npm run stack:reset`.

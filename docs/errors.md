# Error catalog

Every error response is an RFC 9457 Problem Details document with the media type `application/problem+json`. A client reads `status` for the class of error and `code` for the exact case. The `code` values below never change meaning. The `detail` text is for humans and can change.

## Response members

| Member        | Always present             | Description                                                     |
| ------------- | -------------------------- | --------------------------------------------------------------- |
| `type`        | yes                        | `about:blank`: the HTTP status says what kind of problem it is. |
| `title`       | yes                        | The HTTP status phrase, for example `Conflict`.                 |
| `status`      | yes                        | The HTTP status code.                                           |
| `detail`      | yes                        | Human-readable explanation of this occurrence.                  |
| `instance`    | yes                        | Path of the request, without the query string.                  |
| `code`        | yes                        | Stable machine-readable error code (table below).               |
| `requestId`   | yes                        | Same value as the `X-Request-Id` response header.               |
| `traceId`     | when tracing is on         | OpenTelemetry trace id.                                         |
| `errors`      | on 400 `VALIDATION_FAILED` | One `{ field, message }` entry per invalid field.               |
| other members | per code                   | Extra facts about the case, listed in the table below.          |

## Codes

| Status | `code`                 | When                                                                                                                      | Extra members                                | What the client does                                          |
| ------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| 400    | `VALIDATION_FAILED`    | A field of the body, query or path is invalid, or the request has an unknown field.                                       | `errors`                                     | Fix the listed fields. Do not retry the same request.         |
| 400    | `MALFORMED_JSON`       | The body is not valid JSON.                                                                                               | none                                         | Fix the body.                                                 |
| 401    | `MISSING_CREDENTIALS`  | No `Authorization: Bearer` header.                                                                                        | none                                         | Get a token and send it.                                      |
| 401    | `UNAUTHENTICATED`      | The token is malformed, expired, badly signed, or for another issuer or audience. The `WWW-Authenticate` header says why. | none                                         | Get a new token.                                              |
| 403    | `FORBIDDEN`            | The token is valid but does not have the scope of the operation.                                                          | none                                         | Ask for a token with the right scope. Do not retry.           |
| 404    | `PRODUCT_NOT_FOUND`    | No product has this id.                                                                                                   | none                                         | Do not retry. Refresh the local copy of the catalog.          |
| 404    | `NOT_FOUND`            | No route matches the method and path.                                                                                     | none                                         | Fix the URL.                                                  |
| 409    | `PRODUCT_TOKEN_TAKEN`  | Another product already has this `productToken`.                                                                          | `productToken`                               | Read the existing product, or choose another token.           |
| 409    | `INSUFFICIENT_STOCK`   | A negative `delta` is larger than the stock. Nothing changed.                                                             | `availableStock`, `requestedDelta`           | Offer `availableStock` units, or refuse the order.            |
| 413    | `PAYLOAD_TOO_LARGE`    | The body is larger than `BODY_LIMIT` (100 KB by default).                                                                 | none                                         | Send a smaller body.                                          |
| 422    | `STOCK_LIMIT_EXCEEDED` | A positive `delta` takes the stock above 2,147,483,647. Nothing changed.                                                  | `currentStock`, `requestedDelta`, `maxStock` | Send a smaller delta.                                         |
| 429    | `RATE_LIMITED`         | The client sent too many requests in the window.                                                                          | none                                         | Wait for the seconds in the `Retry-After` header, then retry. |
| 500    | `INTERNAL_ERROR`       | An unexpected error. The service logs it with its stack.                                                                  | none                                         | Retry later with backoff. Report the `requestId`.             |
| 503    | `DATABASE_UNAVAILABLE` | The database does not answer, or no connection is free in time.                                                           | none                                         | Wait for the seconds in the `Retry-After` header, then retry. |

## Retry rules

- Retry only 429, 500 and 503, with exponential backoff and jitter.
- `PATCH` with `delta` is not idempotent. If the response is lost, read the product before you send the delta again.
- `PATCH` with `stock`, `GET` and `DELETE` are safe to repeat. A repeated `DELETE` answers 404.
- `POST` is safe to repeat with the same `productToken`: a second attempt answers 409 `PRODUCT_TOKEN_TAKEN` and creates nothing.

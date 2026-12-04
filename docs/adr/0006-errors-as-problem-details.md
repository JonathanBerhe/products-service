# 0006. Errors as RFC 9457 Problem Details with stable codes

Date: 2026-12-04. Status: Accepted.

## Context

Nest's default error body (`{ statusCode, message, error }`) has no stable machine-readable code, and its `message` is sometimes a string, sometimes an array. Clients end up parsing human text.

## Decision

- Every error is an `application/problem+json` document as defined by RFC 9457: `type`, `title`, `status`, `detail`, `instance`, plus the extension members `code`, `requestId`, `traceId` and, for validation, `errors`.
- `type` is `about:blank`, because the status code and `code` identify the problem. We do not publish problem type URLs that nobody serves.
- Domain errors extend `DomainError` with a `code` and a `kind` (`not_found`, `conflict`, `rule_violation`). The filter maps the kind to 404, 409 or 422, so the domain layer stays free of HTTP.
- One global `ProblemDetailsFilter` handles every error. Unexpected errors answer a generic 500 and are logged once, with their stack. Database connection errors answer 503 with `Retry-After`.
- Validation reports one message per field (`stopAtFirstError`). Each DTO puts its basic type rule closest to the property, so that message comes first.

## Consequences

- Clients branch on `code`. The [error catalog](../errors.md) documents every value.
- The filter is registered through `APP_FILTER`, so the e2e tests get the production behavior without extra setup.

import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const REQUEST_ID_HEADER = 'x-request-id';

// Accept ids from a trusted gateway, but only short, log-safe values (no spaces, no newlines).
const SAFE_REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;

/** Reuses a well-formed incoming X-Request-Id, or creates a new UUID. */
export function resolveRequestId(incoming: string | string[] | undefined): string {
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  return candidate && SAFE_REQUEST_ID.test(candidate) ? candidate : randomUUID();
}

/**
 * First middleware of the stack: gives every request an id (`req.id`) and echoes it in the
 * response, so even requests that fail before the router (invalid JSON, too large) carry one.
 * The access log, the error responses and the traces reuse the same id.
 */
export function requestIdMiddleware(
  request: Request,
  response: Response,
  next: NextFunction,
): void {
  const id = resolveRequestId(request.headers[REQUEST_ID_HEADER]);
  Reflect.set(request, 'id', id);
  response.setHeader(REQUEST_ID_HEADER, id);
  next();
}

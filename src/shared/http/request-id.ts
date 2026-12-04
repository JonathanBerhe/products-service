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
 * First middleware: it sets `req.id` and the response header, so that requests that fail before
 * the router (invalid JSON, body too large) also have an id. Logs and errors reuse it.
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

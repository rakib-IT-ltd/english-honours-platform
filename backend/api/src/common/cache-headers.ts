import type { NextFunction, Request, Response } from 'express';

const PRIVATE_PREFIXES = ['/api/v1/me', '/api/v1/admin'];

/** True for the signed-in areas: a student's own data and the whole admin area. */
export function isPrivatePath(path: string): boolean {
  return PRIVATE_PREFIXES.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}

/**
 * Tells browsers, apps and proxies how they may reuse a reply.
 *
 * - Anything signed-in (`/me`, `/admin`, or any request carrying a token) is never stored.
 * - Public reads (the syllabus, study material, the sync manifest) may be stored but must be
 *   re-checked with the server every time (`no-cache`). The server answers an unchanged page with a
 *   tiny 304 because Express adds an ETag; a newly published edit therefore shows on the next open.
 * - Everything else (writes, errors) is never stored.
 */
export function cacheHeaders(request: Request, response: Response, next: NextFunction): void {
  const readOnly = request.method === 'GET' || request.method === 'HEAD';
  const signedIn = Boolean(request.headers.authorization);
  if (readOnly && !signedIn && !isPrivatePath(request.path)) {
    response.setHeader('Cache-Control', 'public, no-cache');
  } else {
    response.setHeader('Cache-Control', 'private, no-store');
  }
  next();
}

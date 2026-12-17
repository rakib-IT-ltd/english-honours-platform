import type { NextFunction, Request, Response } from 'express';

/**
 * Standard protective headers for an API that only returns JSON.
 * (Written by hand instead of adding the `helmet` package: the list is short and fixed.)
 * `docsPath` is left without the strict content policy because the development documentation page
 * needs to run its own scripts.
 */
export function securityHeaders(docsPath: string | null) {
  return function apply(request: Request, response: Response, next: NextFunction): void {
    response.removeHeader('X-Powered-By');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // The website (another address) reads this API, so it must stay readable cross-origin; CORS
    // still decides which origins may.
    response.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    const secure = request.secure || request.headers['x-forwarded-proto'] === 'https';
    if (secure)
      response.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    const docs = docsPath !== null && request.path.startsWith(`/${docsPath}`);
    if (!docs)
      response.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
    next();
  };
}

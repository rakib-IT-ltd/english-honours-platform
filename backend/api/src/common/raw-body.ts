import type { NextFunction, Request, Response } from 'express';

/**
 * Reads a request body as raw bytes (for picture uploads) when its type is one of `types`.
 * Written by hand because `express` itself is not a direct dependency. Over the limit → 413.
 */
export function rawBody(types: readonly string[], limitBytes: number) {
  return function read(request: Request, response: Response, next: NextFunction): void {
    const type = (request.headers['content-type'] ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
    if ((request.method !== 'POST' && request.method !== 'PUT') || !types.includes(type)) {
      next();
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    let rejected = false;
    request.on('data', (chunk: Buffer) => {
      if (rejected) return;
      size += chunk.length;
      if (size > limitBytes) {
        rejected = true;
        response.status(413).json({ statusCode: 413, message: 'The file is too large.' });
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on('end', () => {
      if (rejected) return;
      (request as Request & { body: unknown }).body = Buffer.concat(chunks);
      next();
    });
    request.on('error', () => {
      if (!rejected) next();
    });
  };
}

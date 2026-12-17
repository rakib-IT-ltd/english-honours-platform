import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export interface RateLimitOptions {
  /** Requests per minute for each visitor who is not signed in (reads). 0 turns the limit off. */
  anonymousPerMinute: number;
  /** Requests per minute for each signed-in token (reads). 0 turns the limit off. */
  signedInPerMinute: number;
  /** Changes (POST/PUT/PATCH/DELETE) per minute for each visitor or token. 0 turns the limit off. */
  writesPerMinute: number;
  /**
   * How many reverse proxies sit in front of the API and append to X-Forwarded-For. The visitor's
   * address is taken that many entries from the right, because everything further left can be
   * forged by the visitor.
   */
  proxyHops: number;
  windowMs?: number;
  /** For tests. */
  now?: () => number;
}

export const DEFAULT_RATE_LIMITS = {
  // Anonymous reads are keyed by network address. A generous ceiling, because behind a shared proxy
  // many students can look like one address; it only stops floods.
  anonymousPerMinute: 3000,
  signedInPerMinute: 600,
  writesPerMinute: 120,
  proxyHops: 1,
} as const;

const MAX_BUCKETS = 50_000;

interface Bucket {
  count: number;
  resetAt: number;
}

/** The visitor's address as seen by the nearest trusted proxy (never a value the visitor can forge). */
export function clientAddress(request: Request, proxyHops: number): string {
  const forwarded = request.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded) ? forwarded.join(',') : forwarded;
  const entries = (raw ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (entries.length > 0 && proxyHops > 0) {
    return entries[Math.max(0, entries.length - proxyHops)] ?? 'unknown';
  }
  return request.socket.remoteAddress ?? 'unknown';
}

function bearerToken(request: Request): string | null {
  const header = request.headers.authorization;
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? header;
}

/**
 * A simple in-memory fixed-window limiter (one API process). Tokens are only hashed to make a key and
 * are never stored or logged. Changes and reads are counted separately so reading can never use up
 * the allowance for saving a note.
 */
export function createRateLimiter(options: RateLimitOptions) {
  const windowMs = options.windowMs ?? 60_000;
  const now = options.now ?? Date.now;
  const buckets = new Map<string, Bucket>();

  function sweep(time: number): void {
    for (const [key, bucket] of buckets) if (bucket.resetAt <= time) buckets.delete(key);
    if (buckets.size > MAX_BUCKETS) buckets.clear(); // under attack: forget, rather than run out of memory
  }

  return function rateLimit(request: Request, response: Response, next: NextFunction): void {
    if (request.method === 'OPTIONS' || request.path === '/api/v1/health') return next();
    const write = request.method !== 'GET' && request.method !== 'HEAD';
    const token = bearerToken(request);
    const limit = write
      ? options.writesPerMinute
      : token
        ? options.signedInPerMinute
        : options.anonymousPerMinute;
    if (limit <= 0) return next();

    const who = token
      ? `t:${createHash('sha256').update(token).digest('hex').slice(0, 24)}`
      : `a:${clientAddress(request, options.proxyHops)}`;
    const key = `${write ? 'w' : 'r'}|${who}`;
    const time = now();
    if (buckets.size >= MAX_BUCKETS) sweep(time);
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= time) {
      bucket = { count: 0, resetAt: time + windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      response.setHeader(
        'Retry-After',
        String(Math.max(1, Math.ceil((bucket.resetAt - time) / 1000))),
      );
      response.status(429).json({
        statusCode: 429,
        message: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    next();
  };
}

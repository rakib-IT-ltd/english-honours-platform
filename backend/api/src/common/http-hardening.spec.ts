import { describe, expect, it, vi } from 'vitest';
import type { NextFunction, Request, Response } from 'express';
import { clientAddress, createRateLimiter } from './rate-limit.js';
import { securityHeaders } from './security-headers.js';

function request(over: Partial<Request> & { headers?: Record<string, string> } = {}): Request {
  return {
    method: 'GET',
    path: '/api/v1/books',
    headers: {},
    socket: { remoteAddress: '10.0.0.1' },
    secure: false,
    ...over,
  } as unknown as Request;
}
function response() {
  const headers = new Map<string, string>();
  const res = {
    status: vi.fn(() => res),
    json: vi.fn(() => res),
    setHeader: (name: string, value: string) => headers.set(name, value),
    removeHeader: vi.fn(),
  };
  return { res: res as unknown as Response & typeof res, headers };
}
const limits = { anonymousPerMinute: 3, signedInPerMinute: 5, writesPerMinute: 2, proxyHops: 1 };

describe('client address', () => {
  it('takes the entry the nearest proxy added, not what the visitor wrote', () => {
    const forged = request({ headers: { 'x-forwarded-for': '6.6.6.6, 203.0.113.9' } });
    expect(clientAddress(forged, 1)).toBe('203.0.113.9');
    expect(clientAddress(forged, 2)).toBe('6.6.6.6');
    expect(clientAddress(request(), 1)).toBe('10.0.0.1');
    expect(clientAddress(request({ headers: { 'x-forwarded-for': '1.1.1.1' } }), 3)).toBe(
      '1.1.1.1',
    );
  });
});

describe('rate limiter', () => {
  function run(limit: ReturnType<typeof createRateLimiter>, req: Request) {
    const { res, headers } = response();
    const next = vi.fn() as unknown as NextFunction & ReturnType<typeof vi.fn>;
    limit(req, res, next);
    return { blocked: !(next as ReturnType<typeof vi.fn>).mock.calls.length, res, headers };
  }

  it('lets the allowance through, then answers 429 with Retry-After, then resets', () => {
    let time = 1_000_000;
    const limit = createRateLimiter({ ...limits, now: () => time });
    const visitor = request({ headers: { 'x-forwarded-for': '203.0.113.9' } });
    for (let i = 0; i < 3; i += 1) expect(run(limit, visitor).blocked).toBe(false);
    const fourth = run(limit, visitor);
    expect(fourth.blocked).toBe(true);
    expect(fourth.res.status).toHaveBeenCalledWith(429);
    expect(Number(fourth.headers.get('Retry-After'))).toBeGreaterThan(0);
    time += 60_001;
    expect(run(limit, visitor).blocked).toBe(false);
  });

  it('keeps visitors apart, signed-in users apart by token, and reads apart from changes', () => {
    const limit = createRateLimiter({ ...limits, now: () => 1 });
    const a = request({ headers: { 'x-forwarded-for': '1.1.1.1' } });
    const b = request({ headers: { 'x-forwarded-for': '2.2.2.2' } });
    for (let i = 0; i < 3; i += 1) run(limit, a);
    expect(run(limit, a).blocked).toBe(true);
    expect(run(limit, b).blocked).toBe(false);

    const one = request({ headers: { authorization: 'Bearer token-one' } });
    const two = request({ headers: { authorization: 'Bearer token-two' } });
    for (let i = 0; i < 5; i += 1) run(limit, one);
    expect(run(limit, one).blocked).toBe(true);
    expect(run(limit, two).blocked).toBe(false);

    const save = request({ method: 'PUT', headers: { authorization: 'Bearer token-one' } });
    expect(run(limit, save).blocked).toBe(false); // reading did not use up the allowance for saving
    run(limit, save);
    expect(run(limit, save).blocked).toBe(true);
  });

  it('skips health checks and preflight, and a limit of 0 means off', () => {
    const limit = createRateLimiter({ ...limits, anonymousPerMinute: 1, now: () => 1 });
    const health = request({ path: '/api/v1/health' });
    for (let i = 0; i < 10; i += 1) expect(run(limit, health).blocked).toBe(false);
    const options = request({ method: 'OPTIONS' });
    for (let i = 0; i < 10; i += 1) expect(run(limit, options).blocked).toBe(false);
    const off = createRateLimiter({ ...limits, anonymousPerMinute: 0, now: () => 1 });
    for (let i = 0; i < 50; i += 1) expect(run(off, request()).blocked).toBe(false);
  });
});

describe('security headers', () => {
  it('sets the protective headers and a strict content policy', () => {
    const { res, headers } = response();
    const next = vi.fn();
    securityHeaders(null)(request(), res, next);
    expect(next).toHaveBeenCalled();
    expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(headers.get('X-Frame-Options')).toBe('DENY');
    expect(headers.get('Content-Security-Policy')).toContain("default-src 'none'");
    expect(headers.get('Strict-Transport-Security')).toBeUndefined();
  });

  it('adds HSTS over https and leaves the documentation page without the strict policy', () => {
    const { res, headers } = response();
    securityHeaders('api/docs')(
      request({ path: '/api/docs', headers: { 'x-forwarded-proto': 'https' } }),
      res,
      vi.fn(),
    );
    expect(headers.get('Strict-Transport-Security')).toContain('max-age=');
    expect(headers.get('Content-Security-Policy')).toBeUndefined();
  });
});

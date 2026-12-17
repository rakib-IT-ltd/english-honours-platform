import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { PrismaService } from '../src/database/prisma.service.js';

const fakePrisma = {
  book: { findFirst: () => Promise.resolve(null), findMany: () => Promise.resolve([]) },
  $queryRaw: () => Promise.resolve([{ ok: 1 }]),
  $disconnect: () => Promise.resolve(),
};
const fakeVerifier: IdTokenVerifier = {
  verify: () => Promise.reject(new Error('invalid token')),
};

describe('Hardening (e2e, database stubbed)', () => {
  let app: INestApplication;
  let api: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(IdTokenVerifier)
      .useValue(fakeVerifier)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app, {
      corsOrigins: ['http://app.test'],
      enableSwagger: false,
      rateLimit: { anonymousPerMinute: 4, signedInPerMinute: 3, writesPerMinute: 2, proxyHops: 1 },
    });
    await app.listen(0);
    api = `${(await app.getUrl()).replace('[::1]', 'localhost')}/api/v1`;
  });
  afterAll(async () => {
    await app.close();
  });

  const fromVisitor = (address: string, init: RequestInit = {}) => ({
    ...init,
    headers: { 'X-Forwarded-For': address, ...(init.headers as Record<string, string>) },
  });

  it('sends protective headers and hides the framework name', async () => {
    const res = await fetch(`${api}/sync/books/none/manifest`, fromVisitor('9.9.9.1'));
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('x-powered-by')).toBeNull();
    expect(res.headers.get('referrer-policy')).toBe('no-referrer');
  });

  it('answers 429 after the allowance, only for that visitor, and never for health checks', async () => {
    for (let i = 0; i < 4; i += 1) {
      expect((await fetch(`${api}/books`, fromVisitor('9.9.9.2'))).status).not.toBe(429);
    }
    const blocked = await fetch(`${api}/books`, fromVisitor('9.9.9.2'));
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(blocked.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await fetch(`${api}/books`, fromVisitor('9.9.9.3'))).status).not.toBe(429);
    for (let i = 0; i < 8; i += 1) {
      expect((await fetch(`${api}/health`, fromVisitor('9.9.9.2'))).status).not.toBe(429);
    }
  });

  it('limits changes per signed-in token before any work is done', async () => {
    const post = () =>
      fetch(`${api}/me/study/sections/x/note`, {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer abuser',
          'Content-Type': 'application/json',
          'X-Forwarded-For': '9.9.9.4',
        },
        body: '{}',
      });
    expect((await post()).status).toBe(401); // the token is invalid, but it still counts
    expect((await post()).status).toBe(401);
    expect((await post()).status).toBe(429);
  });
});

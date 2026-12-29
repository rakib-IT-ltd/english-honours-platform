import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { PrismaService } from '../src/database/prisma.service.js';

/** In-memory stand-in: one test book, no sections, no units. */
const fakePrisma = {
  book: {
    findMany: () =>
      Promise.resolve([{ id: 'b1', titleEn: 'Test Book', titleBn: null, author: null }]),
  },
  bookSection: { findMany: () => Promise.resolve([]) },
  contentRevision: { findMany: () => Promise.resolve([]) },
  writer: { findMany: () => Promise.resolve([]) },
  writerWork: { findMany: () => Promise.resolve([]) },
};

describe('GET /search (public)', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(IdTokenVerifier)
      .useValue({ verify: () => Promise.reject(new Error('not used')) })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app, { corsOrigins: ['http://app.test'], enableSwagger: false });
    await app.listen(0);
    baseUrl = (await app.getUrl()).replace('[::1]', 'localhost');
  });

  afterAll(async () => {
    await app.close();
  });

  it('works without a token and returns the three result lists', async () => {
    const res = await fetch(`${baseUrl}/api/v1/search?q=Test`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { query: string; books: { id: string }[]; items: unknown[] };
    expect(body.query).toBe('Test');
    expect(body.books.map((b) => b.id)).toEqual(['b1']);
    expect(body.items).toEqual([]);
  });

  it('answers a missing or one-letter search with empty lists, not an error', async () => {
    for (const path of ['/api/v1/search', '/api/v1/search?q=a']) {
      const res = await fetch(`${baseUrl}${path}`);
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ books: [], sections: [], items: [] });
    }
  });
});

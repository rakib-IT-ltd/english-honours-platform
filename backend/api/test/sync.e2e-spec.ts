import { get } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { PrismaService } from '../src/database/prisma.service.js';

/** Test data only: one published book with two published sections. */
const sections = [
  { id: 's1', sequence: 1, contentUpdatedAt: new Date('2026-01-01T00:00:00.000Z') },
  { id: 's2', sequence: 2, contentUpdatedAt: new Date('2026-01-02T00:00:00.000Z') },
];
const fakePrisma = {
  book: {
    findFirst: ({ where }: { where: { id: string } }) =>
      Promise.resolve(where.id === 'b1' ? { id: 'b1' } : null),
    findMany: () => Promise.resolve([]),
  },
  bookSection: { findMany: () => Promise.resolve(sections) },
  user: { upsert: () => Promise.resolve({ id: 'u1', profile: null }) },
  $disconnect: () => Promise.resolve(),
};
const fakeVerifier: IdTokenVerifier = {
  verify: () =>
    Promise.resolve({ uid: 'f1', email: 'a@example.test', name: 'T', emailVerified: false }),
};

describe('Sync manifest and cache headers (e2e, database stubbed)', () => {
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
    configureApp(app, { corsOrigins: ['http://app.test'], enableSwagger: false });
    await app.listen(0);
    api = `${(await app.getUrl()).replace('[::1]', 'localhost')}/api/v1`;
  });
  afterAll(async () => {
    await app.close();
  });

  it('lists the published sections and reports only the known ids that are gone', async () => {
    const res = await fetch(`${api}/sync/books/b1/manifest?known=s1,gone1,s2`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      bookId: 'b1',
      sections: [
        { id: 's1', sequence: 1, contentUpdatedAt: '2026-01-01T00:00:00.000Z' },
        { id: 's2', sequence: 2, contentUpdatedAt: '2026-01-02T00:00:00.000Z' },
      ],
      removed: ['gone1'],
    });
  });

  it('reveals nothing about ids the device did not name', async () => {
    const body = (await (await fetch(`${api}/sync/books/b1/manifest`)).json()) as {
      removed: string[];
    };
    expect(body.removed).toEqual([]);
  });

  it('answers 404 for an unknown or unpublished book, and 400 for a bad list', async () => {
    expect((await fetch(`${api}/sync/books/nope/manifest`)).status).toBe(404);
    const many = Array.from({ length: 501 }, (_, i) => `id${i}`).join(',');
    expect((await fetch(`${api}/sync/books/b1/manifest?known=${many}`)).status).toBe(400);
    expect((await fetch(`${api}/sync/books/b1/manifest?known=${'x'.repeat(65)}`)).status).toBe(400);
  });

  it('gives public reads an ETag, and a tiny 304 when nothing changed', async () => {
    const first = await fetch(`${api}/sync/books/b1/manifest`);
    const etag = first.headers.get('etag');
    expect(etag).toBeTruthy();
    expect(first.headers.get('cache-control')).toBe('public, no-cache');
    // A browser revalidates with a plain If-None-Match (fetch() itself would add no-cache), so use http.
    const again = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      get(`${api}/sync/books/b1/manifest`, { headers: { 'If-None-Match': etag! } }, (response) => {
        let body = '';
        response.on('data', (chunk: Buffer) => (body += chunk.toString()));
        response.on('end', () => resolve({ status: response.statusCode ?? 0, body }));
      }).on('error', reject);
    });
    expect(again.status).toBe(304);
    expect(again.body).toBe('');
  });

  it('never lets anything signed-in or private be stored', async () => {
    const withToken = await fetch(`${api}/sync/books/b1/manifest`, {
      headers: { Authorization: 'Bearer test' },
    });
    expect(withToken.headers.get('cache-control')).toBe('private, no-store');
    const me = await fetch(`${api}/me`);
    expect(me.headers.get('cache-control')).toBe('private, no-store');
    const admin = await fetch(`${api}/admin/workspace`);
    expect(admin.headers.get('cache-control')).toBe('private, no-store');
    const write = await fetch(`${api}/sync/books/b1/manifest`, { method: 'POST' });
    expect(write.headers.get('cache-control')).toBe('private, no-store');
  });
});

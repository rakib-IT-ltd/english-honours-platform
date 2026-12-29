// Who may reach the writer-suggestion routes. Anyone may send a suggestion; only the Owner reads
// or decides. The services are recorders, so this tests only the layer that decides WHO gets in.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { INestApplication, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { AdminWriterSuggestionsService } from '../src/writers/admin-writer-suggestions.service.js';
import { WritersService } from '../src/writers/writers.service.js';

const USERS: Record<string, { role: string; disabledAt: Date | null }> = {
  owner: { role: 'OWNER', disabledAt: null },
  editor: { role: 'EDITOR', disabledAt: null },
  student: { role: 'STUDENT', disabledAt: null },
};

const fakeVerifier: IdTokenVerifier = {
  verify: (token) => {
    const [prefix, uid, email] = token.split(':');
    if (prefix !== 'test' || !uid) return Promise.reject(new Error('bad token'));
    return Promise.resolve({ uid, email: email ?? null, name: null, emailVerified: false });
  },
};

const fakePrisma = {
  user: {
    upsert: ({ where }: { where: { firebaseUid: string } }) =>
      Promise.resolve({
        id: `id-${where.firebaseUid}`,
        email: `${where.firebaseUid}@example.test`,
        displayName: null,
        profile: null,
        ...(USERS[where.firebaseUid] ?? { role: 'STUDENT', disabledAt: null }),
      }),
  },
};

const calls: string[] = [];

function recorder(service: Type<object>, name: string): object {
  const stub: Record<string, unknown> = {};
  for (const method of Object.getOwnPropertyNames(service.prototype)) {
    if (method === 'constructor') continue;
    stub[method] = () => {
      calls.push(`${name}.${method}`);
      return Promise.resolve({ ok: true });
    };
  }
  return stub;
}

const ID = '11111111-2222-4333-8444-555555555555';
const INBOX = [
  { method: 'GET', path: '/admin/writer-suggestions', body: undefined },
  { method: 'PATCH', path: `/admin/writer-suggestions/${ID}`, body: { status: 'ACCEPTED' } },
] as const;

describe('Writer suggestions access (e2e, database and Firebase stubbed)', () => {
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(IdTokenVerifier)
      .useValue(fakeVerifier)
      .overrideProvider(AdminWriterSuggestionsService)
      .useValue(recorder(AdminWriterSuggestionsService, 'inbox'))
      .overrideProvider(WritersService)
      .useValue(recorder(WritersService, 'public'))
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app, { corsOrigins: [], enableSwagger: false });
    await app.listen(0);
    baseUrl = (await app.getUrl()).replace('[::1]', 'localhost');
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    calls.length = 0;
  });

  const send = (
    route: { method: string; path: string; body?: unknown },
    token: string | null,
  ): Promise<Response> =>
    fetch(`${baseUrl}/api/v1${route.path}`, {
      method: route.method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: token } : {}),
      },
      ...(route.body === undefined ? {} : { body: JSON.stringify(route.body) }),
    });

  it('the inbox is the Owner’s alone', async () => {
    for (const route of INBOX) {
      expect((await send(route, null)).status, route.path).toBe(401);
      expect((await send(route, 'Bearer garbage')).status, route.path).toBe(401);
      for (const who of ['student', 'editor']) {
        const res = await send(route, `Bearer test:${who}:${who}@example.test`);
        expect(res.status, `${who} ${route.method}`).toBe(403);
      }
    }
    expect(calls).toEqual([]);
    for (const route of INBOX) {
      calls.length = 0;
      const res = await send(route, 'Bearer test:owner:owner@example.test');
      expect(res.status, route.method).toBeLessThan(300);
      expect(calls).toHaveLength(1);
    }
  });

  it('anyone may send a suggestion, and it never reaches the inbox service', async () => {
    const res = await send(
      {
        method: 'POST',
        path: '/writers/test-writer/suggestions',
        body: { message: 'The birth year looks wrong.' },
      },
      null,
    );
    expect(res.status).toBe(201);
    expect(calls).toEqual(['public.suggest']);
  });

  it('a bad suggestion is refused before any service runs', async () => {
    for (const body of [
      { message: 'ok' },
      { message: 'A fine message here', status: 'ACCEPTED' },
      { message: 'A fine message here', sectionKey: 'nonsense' },
    ]) {
      const res = await send(
        { method: 'POST', path: '/writers/test-writer/suggestions', body },
        null,
      );
      expect(res.status, JSON.stringify(body)).toBeGreaterThanOrEqual(400);
      expect(res.status).toBeLessThan(500);
    }
    expect(calls).toEqual([]);
  });
});

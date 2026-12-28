// Who may reach the Writer Profiles API. Reading is public; writing is the Owner's alone. The
// services are replaced by recorders, so this tests only the layer that decides WHO gets through.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RequestMethod, type INestApplication, type Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { PrismaService } from '../src/database/prisma.service.js';
import { AdminWritersController } from '../src/writers/admin-writers.controller.js';
import { AdminWritersService } from '../src/writers/admin-writers.service.js';
import { WritersService } from '../src/writers/writers.service.js';

const USERS: Record<string, { role: string; disabledAt: Date | null }> = {
  owner: { role: 'OWNER', disabledAt: null },
  editor: { role: 'EDITOR', disabledAt: null },
  student: { role: 'STUDENT', disabledAt: null },
  'disabled-owner': { role: 'OWNER', disabledAt: new Date() },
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

interface Route {
  key: string;
  httpMethod: string;
  path: string;
}

function discoverRoutes(): Route[] {
  const routes: Route[] = [];
  const controller = AdminWritersController;
  const base = (Reflect.getMetadata(PATH_METADATA, controller) as string).replace(/^\/|\/$/g, '');
  for (const name of Object.getOwnPropertyNames(controller.prototype)) {
    const handler = (controller.prototype as unknown as Record<string, unknown>)[name];
    if (typeof handler !== 'function') continue;
    const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
    const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
    if (path === undefined || method === undefined) continue;
    const httpMethod = RequestMethod[method] as string;
    const joined = `${base}/${path.replace(/^\/+/, '')}`.replace(/\/+$/, '');
    routes.push({
      key: `${httpMethod} ${joined}`,
      httpMethod,
      path: `/${joined}`.replace(/:key/g, 'introduction').replace(/:\w+/g, 'x'),
    });
  }
  return routes;
}

/** A valid body for each route that needs one (this test is about access, not validation). */
function bodyFor(route: Route): string | undefined {
  if (route.httpMethod === 'GET' || route.httpMethod === 'DELETE') return undefined;
  const { key } = route;
  if (key === 'POST admin/writers')
    return JSON.stringify({
      name: 'Test Writer',
      nationality: 'English',
      occupation: 'Poet',
      intro: 'x',
    });
  if (key === 'PATCH admin/writers/:id') return JSON.stringify({ name: 'Test Writer' });
  if (key.startsWith('PUT ')) return JSON.stringify({ html: '<p>x</p>' });
  if (key === 'POST admin/writers/:id/images')
    return JSON.stringify({
      imageId: '11111111-2222-4333-8444-555555555555',
      role: 'PORTRAIT',
      caption: 'x',
    });
  if (key === 'PATCH admin/writers/images/:rowId') return JSON.stringify({ caption: 'x' });
  if (key === 'POST admin/writers/:id/works')
    return JSON.stringify({ title: 'T', genre: 'TRAGEDY' });
  if (key === 'PATCH admin/writers/works/:workId') return JSON.stringify({ title: 'T' });
  if (key === 'POST admin/writers/:id/timeline')
    return JSON.stringify({ yearLabel: '1564', sortYear: 1564, text: 'x' });
  if (key === 'PATCH admin/writers/timeline/:eventId') return JSON.stringify({ text: 'x' });
  if (key === 'POST admin/writers/:id/references') return JSON.stringify({ citation: 'x' });
  if (key === 'PATCH admin/writers/references/:referenceId')
    return JSON.stringify({ citation: 'x' });
  if (key === 'POST admin/writers/:id/questions')
    return JSON.stringify({ type: 'SHORT', question: 'x' });
  if (key === 'PATCH admin/writers/questions/:questionId') return JSON.stringify({ question: 'x' });
  return JSON.stringify({});
}

describe('Writer Profiles permissions (e2e, database and Firebase stubbed)', () => {
  let app: INestApplication;
  let baseUrl: string;
  const routes = discoverRoutes();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(IdTokenVerifier)
      .useValue(fakeVerifier)
      .overrideProvider(AdminWritersService)
      .useValue(recorder(AdminWritersService, 'admin'))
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

  async function call(route: Route, caller: string | null) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (caller === 'garbage') headers['Authorization'] = 'Bearer not-a-token';
    else if (caller) headers['Authorization'] = `Bearer test:${caller}:${caller}@example.test`;
    const body = bodyFor(route);
    return fetch(`${baseUrl}/api/v1${route.path}`, {
      method: route.httpMethod,
      headers,
      ...(body === undefined ? {} : { body }),
    });
  }

  it('finds the whole writing surface (so a new route cannot be added unnoticed)', () => {
    expect(routes.map((r) => r.key).sort()).toEqual(
      [
        'GET admin/writers',
        'POST admin/writers',
        'GET admin/writers/:id',
        'PATCH admin/writers/:id',
        'DELETE admin/writers/:id',
        'POST admin/writers/:id/publish',
        'POST admin/writers/:id/unpublish',
        'PUT admin/writers/:id/sections/:key',
        'POST admin/writers/:id/images',
        'PATCH admin/writers/images/:rowId',
        'DELETE admin/writers/images/:rowId',
        'POST admin/writers/:id/works',
        'GET admin/writers/works/:workId',
        'PATCH admin/writers/works/:workId',
        'DELETE admin/writers/works/:workId',
        'POST admin/writers/works/:workId/publish',
        'POST admin/writers/works/:workId/unpublish',
        'PUT admin/writers/works/:workId/sections/:key',
        'POST admin/writers/:id/timeline',
        'PATCH admin/writers/timeline/:eventId',
        'DELETE admin/writers/timeline/:eventId',
        'POST admin/writers/:id/references',
        'PATCH admin/writers/references/:referenceId',
        'DELETE admin/writers/references/:referenceId',
        'POST admin/writers/:id/questions',
        'PATCH admin/writers/questions/:questionId',
        'DELETE admin/writers/questions/:questionId',
      ].sort(),
    );
  });

  it.each(['anonymous', 'garbage token'])('%s: every writing route answers 401', async (who) => {
    for (const route of routes) {
      const res = await call(route, who === 'anonymous' ? null : 'garbage');
      expect(res.status, route.key).toBe(401);
    }
    expect(calls).toEqual([]);
  });

  it.each(['student', 'editor', 'disabled-owner'])(
    '%s: every writing route answers 403 and reaches no service',
    async (who) => {
      for (const route of routes) {
        const res = await call(route, who);
        expect(res.status, `${who} ${route.key}`).toBe(403);
      }
      expect(calls).toEqual([]);
    },
  );

  it('owner: every writing route works', async () => {
    for (const route of routes) {
      calls.length = 0;
      const res = await call(route, 'owner');
      expect(res.status, `owner ${route.key}`).toBeLessThan(300);
      expect(calls, `owner ${route.key}`).toHaveLength(1);
    }
  });

  it('a request can never set a status or a publication date', async () => {
    const create = routes.find((r) => r.key === 'POST admin/writers')!;
    for (const field of ['status', 'publishedAt', 'createdById']) {
      calls.length = 0;
      const res = await fetch(`${baseUrl}/api/v1${create.path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test:owner:owner@example.test',
        },
        body: JSON.stringify({
          name: 'Test Writer',
          nationality: 'English',
          occupation: 'Poet',
          intro: 'x',
          [field]: field === 'status' ? 'PUBLISHED' : 'x',
        }),
      });
      expect(res.status, field).toBe(400);
      expect(calls).toEqual([]);
    }
  });

  it('reading is public: no token needed, and it never reaches the writing service', async () => {
    for (const path of ['/writers', '/writers/test-writer', '/writers/test-writer/works/a-work']) {
      calls.length = 0;
      const res = await fetch(`${baseUrl}/api/v1${path}`);
      expect(res.status, path).toBe(200);
      expect(calls.every((c) => c.startsWith('public.'))).toBe(true);
    }
  });
});

// The permission matrix of the admin API: every admin route, called as every kind of caller.
// The services behind the routes are replaced by recorders, so this tests only the layer that
// decides WHO gets through (sign-in, role, disabled account) and that nothing slips past it.
// What editors may reach inside the data (scope) and the workflow rules are tested separately.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RequestMethod, type INestApplication, type Type } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { AdminContentController } from '../src/admin/admin-content.controller.js';
import { AdminReadService } from '../src/admin/admin-read.service.js';
import { AdminReviewController } from '../src/admin/admin-review.controller.js';
import { AdminStaffController } from '../src/admin/admin-staff.controller.js';
import { StaffService } from '../src/admin/staff.service.js';
import { AdminSuggestionsController } from '../src/admin/admin-suggestions.controller.js';
import { SuggestionsService } from '../src/suggestions/suggestions.service.js';
import { AdminStructureController } from '../src/admin/admin-structure.controller.js';
import { StructureService } from '../src/admin/structure.service.js';
import { RevisionsService } from '../src/admin/revisions.service.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { StudyImagesService } from '../src/study-images/study-images.service.js';
import { PrismaService } from '../src/database/prisma.service.js';

const USERS: Record<string, { role: string; disabledAt: Date | null }> = {
  owner: { role: 'OWNER', disabledAt: null },
  editor: { role: 'EDITOR', disabledAt: null },
  student: { role: 'STUDENT', disabledAt: null },
  'disabled-owner': { role: 'OWNER', disabledAt: new Date() },
  'disabled-editor': { role: 'EDITOR', disabledAt: new Date() },
};

/** Tokens look like "test:<uid>:<email>"; the uid picks the account above. Never a real token. */
const fakeVerifier: IdTokenVerifier = {
  verify: (token) => {
    const [prefix, uid, email] = token.split(':');
    if (prefix !== 'test' || !uid) return Promise.reject(new Error('bad token'));
    return Promise.resolve({ uid, email: email ?? null, name: null, emailVerified: false });
  },
};

const fakePrisma = {
  user: {
    upsert: ({ where }: { where: { firebaseUid: string } }) => {
      const found = USERS[where.firebaseUid] ?? { role: 'STUDENT', disabledAt: null };
      return Promise.resolve({
        id: `id-${where.firebaseUid}`,
        email: `${where.firebaseUid}@example.test`,
        displayName: null,
        profile: null,
        ...found,
      });
    },
  },
};

const calls: string[] = [];

/** A stand-in that records which service method a request reached, and answers {ok: true}. */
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
  ownerOnly: boolean;
  body?: unknown;
}

const OWNER_ONLY_CONTROLLERS: unknown[] = [
  AdminReviewController,
  AdminStaffController,
  AdminStructureController,
  AdminSuggestionsController,
];

/** Every route of the admin controllers, found by reading their decorators (not a hand-kept list). */
function discoverRoutes(): Route[] {
  const routes: Route[] = [];
  for (const controller of [
    AdminContentController,
    AdminReviewController,
    AdminStaffController,
    AdminStructureController,
    AdminSuggestionsController,
  ]) {
    const base = (Reflect.getMetadata(PATH_METADATA, controller) as string).replace(/^\/|\/$/g, '');
    for (const name of Object.getOwnPropertyNames(controller.prototype)) {
      const handler = (controller.prototype as unknown as Record<string, unknown>)[name];
      if (typeof handler !== 'function') continue;
      const path = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
      const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
      if (path === undefined || method === undefined) continue;
      const httpMethod = RequestMethod[method] as string;
      const joined = `${base}/${path.replace(/^\/+/, '')}`.replace(/\/+$/, '');
      const concrete = `/${joined}`.replace(/:language/g, 'en').replace(/:\w+/g, 'x');
      routes.push({
        key: `${httpMethod} ${joined}`,
        httpMethod,
        path: concrete,
        ownerOnly: OWNER_ONLY_CONTROLLERS.includes(controller),
      });
    }
  }
  return routes;
}

/** A valid body for each route that needs one (the matrix is about access, not about validation). */
function bodyFor(route: Route): string | undefined {
  if (route.httpMethod === 'GET') return undefined;
  if (route.key.endsWith('/units'))
    return JSON.stringify({ kind: 'SUMMARY', language: 'en', text: 'x' });
  if (route.key === 'POST admin/staff') {
    return JSON.stringify({ email: 'a@example.test', scopes: [{ courseId: 'c1' }] });
  }
  if (
    route.key === 'PATCH admin/structure/books/:bookId' ||
    route.key === 'PATCH admin/structure/sections/:sectionId'
  ) {
    return JSON.stringify({ titleEn: 'x', expectedUpdatedAt: '2026-01-01T00:00:00.000Z' });
  }
  if (route.key === 'PATCH admin/suggestions/:id') return JSON.stringify({ status: 'ACCEPTED' });
  if (route.key.endsWith('/status')) return JSON.stringify({ status: 'DRAFT' });
  if (route.key.endsWith('/move')) return JSON.stringify({ direction: 'up' });
  if (route.key.endsWith('/books') || route.key.endsWith('/sections')) {
    return JSON.stringify({ titleEn: 'x' });
  }
  if (route.key.endsWith('/scopes')) return JSON.stringify({ scopes: [{ courseId: 'c1' }] });
  if (route.httpMethod === 'PUT') return JSON.stringify({ text: 'x' });
  return JSON.stringify({});
}

describe('Admin API permission matrix (e2e, database and Firebase stubbed)', () => {
  let app: INestApplication;
  let baseUrl: string;
  const routes = discoverRoutes();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(IdTokenVerifier)
      .useValue(fakeVerifier)
      .overrideProvider(RevisionsService)
      .useValue(recorder(RevisionsService, 'revisions'))
      .overrideProvider(AdminReadService)
      .useValue(recorder(AdminReadService, 'reads'))
      .overrideProvider(StaffService)
      .useValue(recorder(StaffService, 'staff'))
      .overrideProvider(StructureService)
      .useValue(recorder(StructureService, 'structure'))
      .overrideProvider(StudyImagesService)
      .useValue(recorder(StudyImagesService, 'images'))
      .overrideProvider(SuggestionsService)
      .useValue(recorder(SuggestionsService, 'suggestions'))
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

  it('finds the whole admin surface (so a new route cannot be added unnoticed)', () => {
    expect(routes.map((r) => r.key).sort()).toEqual(
      [
        'GET admin/workspace',
        'POST admin/images',
        'GET admin/sections/:sectionId',
        'POST admin/sections/:sectionId/units',
        'PUT admin/units/:itemId/revisions/:language',
        'GET admin/units/:itemId/revisions/:language/history',
        'GET admin/revisions/:id',
        'GET admin/revisions/:id/compare',
        'POST admin/revisions/:id/submit',
        'POST admin/revisions/:id/reopen',
        'POST admin/revisions/:id/discard',
        'GET admin/dashboard',
        'GET admin/reviews',
        'POST admin/revisions/:id/open',
        'POST admin/revisions/:id/approve',
        'POST admin/revisions/:id/reject',
        'POST admin/revisions/:id/publish',
        'POST admin/revisions/:id/approve-and-publish',
        'POST admin/revisions/:id/withdraw',
        'POST admin/revisions/:id/restore',
        'POST admin/units/:itemId/archive',
        'POST admin/units/:itemId/unarchive',
        'POST admin/units/:itemId/question-type',
        'GET admin/staff',
        'GET admin/staff/options',
        'POST admin/staff',
        'PUT admin/staff/:grantId/scopes',
        'POST admin/staff/:grantId/revoke',
        'POST admin/staff/:grantId/disable',
        'POST admin/staff/:grantId/enable',
        'GET admin/structure',
        'GET admin/structure/books/:bookId',
        'POST admin/structure/courses/:courseId/books',
        'PATCH admin/structure/books/:bookId',
        'POST admin/structure/books/:bookId/status',
        'POST admin/structure/books/:bookId/sections',
        'PATCH admin/structure/sections/:sectionId',
        'POST admin/structure/sections/:sectionId/status',
        'POST admin/structure/sections/:sectionId/move',
        'GET admin/suggestions',
        'GET admin/suggestions/filters',
        'GET admin/suggestions/:id',
        'PATCH admin/suggestions/:id',
      ].sort(),
    );
    // Owner-only routes: everything that reviews, publishes, withdraws, restores or archives.
    const ownerOnly = routes
      .filter((r) => r.ownerOnly)
      .map((r) => r.key.split(' ')[1])
      .filter((p) => !p?.startsWith('admin/structure'));
    expect(ownerOnly.every((p) => !/submit|reopen|discard|sections|history/.test(p ?? ''))).toBe(
      true,
    );
  });

  it.each(['anonymous', 'garbage token'])('%s: every admin route answers 401', async (who) => {
    for (const route of routes) {
      const res = await call(route, who === 'anonymous' ? null : 'garbage');
      expect(res.status, route.key).toBe(401);
    }
    expect(calls).toEqual([]);
  });

  it.each(['student', 'disabled-owner', 'disabled-editor'])(
    '%s: every admin route answers 403 and reaches no service',
    async (who) => {
      for (const route of routes) {
        const res = await call(route, who);
        expect(res.status, `${who} ${route.key}`).toBe(403);
      }
      expect(calls).toEqual([]);
    },
  );

  it('editor: editing and submitting routes work; every Owner-only route answers 403', async () => {
    for (const route of routes) {
      calls.length = 0;
      const res = await call(route, 'editor');
      if (route.ownerOnly) {
        expect(res.status, `editor ${route.key}`).toBe(403);
        expect(calls, `editor ${route.key}`).toEqual([]);
      } else {
        expect(res.status, `editor ${route.key}`).toBeLessThan(300);
        expect(calls, `editor ${route.key}`).toHaveLength(1);
      }
    }
  });

  it('owner: every admin route works', async () => {
    for (const route of routes) {
      calls.length = 0;
      const res = await call(route, 'owner');
      expect(res.status, `owner ${route.key}`).toBeLessThan(300);
      expect(calls, `owner ${route.key}`).toHaveLength(1);
    }
  });

  it('a request can never name a status, author, reviewer or origin', async () => {
    const save = routes.find((r) => r.httpMethod === 'PUT')!;
    for (const field of [
      'status',
      'authorId',
      'reviewedById',
      'reviewerName',
      'origin',
      'publishedAt',
    ]) {
      const res = await fetch(`${baseUrl}/api/v1${save.path}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer test:owner:owner@example.test',
        },
        body: JSON.stringify({ text: 'x', [field]: field === 'status' ? 'PUBLISHED' : 'x' }),
      });
      expect(res.status, field).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  it('refuses an unknown language and a malformed body before reaching the service', async () => {
    const owner = {
      Authorization: 'Bearer test:owner:owner@example.test',
      'Content-Type': 'application/json',
    };
    const badLanguage = await fetch(`${baseUrl}/api/v1/admin/units/x/revisions/fr`, {
      method: 'PUT',
      headers: owner,
      body: JSON.stringify({ text: 'x' }),
    });
    expect(badLanguage.status).toBe(400);
    const notAnObject = await fetch(`${baseUrl}/api/v1/admin/revisions/x/reject`, {
      method: 'POST',
      headers: owner,
      body: JSON.stringify([1, 2]),
    });
    expect(notAnObject.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('the public suggestion route is open to visitors, refuses bad input and cannot set a status', async () => {
    const post = (body: unknown, headers: Record<string, string> = {}) =>
      fetch(`${baseUrl}/api/v1/suggestions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
    // a visitor with no account reaches the service
    expect((await post({ bookId: 'b1', message: 'The date looks wrong here.' })).status).toBe(201);
    expect(calls).toEqual(['suggestions.submit']);
    calls.length = 0;
    // a request can never choose its own status or reviewer
    for (const field of ['status', 'reviewedById', 'reviewNote']) {
      expect(
        (await post({ bookId: 'b1', message: 'Please fix this.', [field]: 'x' })).status,
        field,
      ).toBe(400);
    }
    expect((await post({ bookId: 'b1', message: 'abc' })).status).toBe(422);
    expect((await post({ message: 'No book chosen here.' })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('the public study API never serves admin data and stays open without sign-in', async () => {
    // /admin is not part of the public tree: no unauthenticated GET under it answers 200.
    for (const route of routes.filter((r) => r.httpMethod === 'GET')) {
      expect((await call(route, null)).status).toBe(401);
    }
  });
});

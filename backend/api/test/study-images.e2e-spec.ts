// Picture upload and serving, over real HTTP with the database and Firebase stubbed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { IdTokenVerifier } from '../src/authentication/id-token-verifier.js';
import { PrismaService } from '../src/database/prisma.service.js';

const ROLES: Record<string, string> = { owner: 'OWNER', editor: 'EDITOR', student: 'STUDENT' };
const fakeVerifier: IdTokenVerifier = {
  verify: (token) => {
    const [prefix, uid] = token.split(':');
    if (prefix !== 'test' || !uid) return Promise.reject(new Error('bad token'));
    return Promise.resolve({ uid, email: `${uid}@example.test`, name: null, emailVerified: false });
  },
};

const stored = new Map<string, { mimeType: string; data: Uint8Array }>();
const fakePrisma = {
  user: {
    upsert: ({ where }: { where: { firebaseUid: string } }) =>
      Promise.resolve({
        id: `id-${where.firebaseUid}`,
        email: `${where.firebaseUid}@example.test`,
        displayName: null,
        profile: null,
        role: ROLES[where.firebaseUid] ?? 'STUDENT',
        disabledAt: null,
      }),
  },
  studyImage: {
    create: ({ data }: { data: { mimeType: string; data: Uint8Array } }) => {
      const id = `00000000-0000-4000-8000-${String(stored.size + 1).padStart(12, '0')}`;
      stored.set(id, { mimeType: data.mimeType, data: data.data });
      return Promise.resolve({ id });
    },
    findUnique: ({ where }: { where: { id: string } }) =>
      Promise.resolve(stored.get(where.id) ?? null),
  },
};

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('not really a picture but starts like one'),
]);

describe('study pictures (e2e)', () => {
  let app: INestApplication;
  let base: string;
  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
      .overrideProvider(IdTokenVerifier)
      .useValue(fakeVerifier)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app, { corsOrigins: [], enableSwagger: false });
    await app.listen(0);
    base = `${(await app.getUrl()).replace('[::1]', 'localhost')}/api/v1`;
  });
  afterAll(async () => {
    await app.close();
  });

  const upload = (who: string | null, body: Buffer, type = 'image/png') =>
    fetch(`${base}/admin/images`, {
      method: 'POST',
      headers: {
        'Content-Type': type,
        ...(who ? { Authorization: `Bearer test:${who}` } : {}),
      },
      body: new Uint8Array(body),
    });

  it('lets the Owner upload, and anyone read the picture back unchanged', async () => {
    const response = await upload('owner', PNG);
    expect(response.status).toBe(201);
    const { id, path } = (await response.json()) as { id: string; path: string };
    expect(path).toBe(`/study-images/${id}`);
    const read = await fetch(`${base}/study-images/${id}`);
    expect(read.status).toBe(200);
    expect(read.headers.get('content-type')).toBe('image/png');
    expect(read.headers.get('cache-control')).toContain('immutable');
    expect(read.headers.get('x-content-type-options')).toBe('nosniff');
    expect(Buffer.from(await read.arrayBuffer()).equals(PNG)).toBe(true);
  });

  it('refuses editors, students and signed-out callers', async () => {
    expect((await upload('editor', PNG)).status).toBe(403);
    expect((await upload('student', PNG)).status).toBe(403);
    expect((await upload(null, PNG)).status).toBe(401);
  });

  it('checks the real file type, the size and the body', async () => {
    expect((await upload('owner', Buffer.from('GIF89a-not-allowed'))).status).toBe(415);
    expect((await upload('owner', Buffer.from('<svg onload=alert(1)>'))).status).toBe(415);
    expect((await upload('owner', Buffer.concat([PNG, Buffer.alloc(1_600_000)]))).status).toBe(413);
    expect((await upload('owner', Buffer.alloc(0))).status).toBe(400);
  });

  it('answers 404 for an unknown or malformed id', async () => {
    expect((await fetch(`${base}/study-images/00000000-0000-4000-8000-0000000000ff`)).status).toBe(
      404,
    );
    expect((await fetch(`${base}/study-images/..%2Fetc`)).status).toBe(404);
  });
});

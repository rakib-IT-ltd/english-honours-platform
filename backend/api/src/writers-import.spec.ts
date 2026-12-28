// The draft import script (scripts/import-writer.mjs) against a real, migrated PostgreSQL.
// Skipped unless CMS_TEST_DATABASE_URL is set. Uses the real Shakespeare draft file, then removes
// everything it created. The test account is a clearly labelled TEST user.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminActor } from './admin/actor.js';
import { PrismaService } from './database/prisma.service.js';
import { AdminWritersService } from './writers/admin-writers.service.js';
import { WritersService } from './writers/writers.service.js';

const url = process.env['CMS_TEST_DATABASE_URL'];
const file = resolve(__dirname, '../../../docs/writers/shakespeare.draft.json');

describe.skipIf(!url)('writer draft import (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const email = `import-${run}@test.invalid`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const owner: AdminActor = { id: `imp-${run}`, email, displayName: null, role: 'OWNER' };
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);
  const slug = 'william-shakespeare';
  let preexisting = false;

  const runScript = () =>
    execFileSync('node', ['scripts/import-writer.mjs', file, '--owner', email], {
      cwd: resolve(__dirname, '..'),
      env: { ...process.env, DATABASE_URL: url },
      encoding: 'utf8',
    });

  beforeAll(async () => {
    await raw.connect();
    preexisting = (await sql(`SELECT 1 FROM "Writer" WHERE slug = $1`, [slug])).rowCount === 1;
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt") VALUES ($1,$1,$2,'OWNER'::"UserRole",now())`,
      [owner.id, email],
    );
  });

  afterAll(async () => {
    if (!preexisting) await sql(`DELETE FROM "Writer" WHERE slug = $1`, [slug]);
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = $1`, [owner.id]);
    await sql(`DELETE FROM "User" WHERE "id" = $1`, [owner.id]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('creates drafts only, nothing public, and refuses to run twice', async () => {
    if (preexisting) return; // never touch a real profile
    expect(runScript()).toContain('Nothing is published');
    const admin = new AdminWritersService(prisma);
    const reader = new WritersService(prisma);

    const list = await admin.list(owner);
    const row = list.find((w) => w.slug === slug);
    expect(row?.status).toBe('DRAFT');
    expect(row?.sectionCount).toBe(15);
    expect(await reader.list({})).toMatchObject({ total: expect.any(Number) });
    await expect(reader.detail(slug)).rejects.toThrow();

    const full = await admin.get(owner, row!.id);
    expect(full.missingSections).toEqual([]);
    expect(full.images).toEqual([]);
    expect(full.works.length).toBeGreaterThan(10);
    expect(full.works.every((work) => work.status === 'DRAFT')).toBe(true);
    expect(full.examQuestions.every((q) => q.sourceVerified === false)).toBe(true);
    expect(full.timeline.some((event) => event.certainty === 'DISPUTED')).toBe(true);
    const section = full.sections.find((s) => s.key === 'major-works');
    expect(section?.html).toContain('<h3>Tragedies</h3>');
    expect(section?.html).toContain('<ul><li>');

    // a second run changes nothing
    expect(runScript()).toContain('Nothing changed');
    const count = await sql(`SELECT count(*)::int AS n FROM "Writer" WHERE slug = $1`, [slug]);
    expect(count.rows[0].n).toBe(1);

    // and the draft is complete enough that the Owner can publish it after review
    await admin.publish(owner, row!.id);
    const published = await reader.detail(slug);
    expect(published.sections).toHaveLength(15);
    expect(published.images).toEqual([]); // no picture without a checked licence
    expect(published.works).toEqual([]); // works stay drafts until published one by one
    await admin.unpublish(owner, row!.id);
  });
});

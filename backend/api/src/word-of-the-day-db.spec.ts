// The word of the day against a real, migrated PostgreSQL. Skipped unless CMS_TEST_DATABASE_URL
// is set. Rows use a per-run id and are removed afterwards. Clearly labelled TEST data only.
import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from './database/prisma.service.js';
import { StudyService } from './study/study.service.js';

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('word of the day (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `wd-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const study = new StudyService(prisma);
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);
  let sequence = 0;

  const section = (name: string, status = 'PUBLISHED') =>
    sql(
      `INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$3,$4,$5::"PublicationStatus",now())`,
      [id(name), id('book'), (sequence += 1), `Test ${name}`, status],
    );
  const entry = async (name: string, sectionName: string, word: string, archived = false) => {
    await sql(
      `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","archivedAt","updatedAt") VALUES ($1,$2,'VOCABULARY'::"StudyResourceKind",$3,$4,now())`,
      [id(name), id(sectionName), (sequence += 1), archived ? new Date() : null],
    );
    for (const [language, text] of [
      ['en', word],
      ['bn', `${word}-bn`],
    ] as const) {
      await sql(
        `INSERT INTO "ContentRevision" ("id","itemId","language","versionNumber","text","status","publishedAt","updatedAt") VALUES ($1,$2,$3,1,$4,'PUBLISHED'::"RevisionStatus",now(),now())`,
        [id(`${name}-${language}`), id(name), language, text],
      );
    }
  };

  beforeAll(async () => {
    await raw.connect();
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "Course" ("id","syllabusId","code","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$1,'Test course','PUBLISHED',now())`,
      [id('course'), id('syllabus')],
    );
    await sql(
      `INSERT INTO "Book" ("id","courseId","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,'Test Book','PUBLISHED',now())`,
      [id('book'), id('course')],
    );
    await section('open');
    await section('draft', 'DRAFT');
    await entry('shown', 'open', `TESTWORD-${run}`);
    await entry('hiddenSection', 'draft', `HIDDEN-SECTION-${run}`);
    await entry('archived', 'open', `ARCHIVED-${run}`, true);
  });

  afterAll(async () => {
    for (const table of ['ContentRevision', 'StudyItem', 'BookSection', 'Book', 'Course']) {
      const column = table === 'ContentRevision' ? 'itemId' : 'id';
      await sql(`DELETE FROM "${table}" WHERE "${column}" LIKE $1`, [`wd-${run}-%`]);
    }
    await raw.end();
    await prisma.$disconnect();
  });

  it('only ever offers published, unarchived vocabulary of public sections', async () => {
    // every day of a long stretch lands on some entry; none may be a hidden one
    for (let day = 0; day < 60; day += 1) {
      const now = new Date(Date.UTC(2026, 0, 1 + day, 6));
      const { word } = await study.wordOfTheDay(now);
      expect(word).not.toBeNull();
      expect(word?.word).not.toContain(`HIDDEN-SECTION-${run}`);
      expect(word?.word).not.toContain(`ARCHIVED-${run}`);
    }
  });

  it('gives the same entry all day and carries the Bangla meaning', async () => {
    const morning = await study.wordOfTheDay(new Date('2026-03-05T00:30:00Z'));
    const evening = await study.wordOfTheDay(new Date('2026-03-05T17:00:00Z'));
    expect(evening.word?.itemId).toBe(morning.word?.itemId);
    expect(morning.word?.meaningBn).toBe(`${morning.word?.word}-bn`);
  });

  it('carries the example sentence of the English entry', async () => {
    await sql(`UPDATE "ContentRevision" SET "example" = $1 WHERE "id" = $2`, [
      `TEST example ${run}.`,
      id('shown-en'),
    ]);
    let found: string | null | undefined;
    for (let day = 0; day < 400 && found === undefined; day += 1) {
      const { word } = await study.wordOfTheDay(new Date(Date.UTC(2026, 0, 1 + day, 6)));
      if (word?.itemId === id('shown')) found = word.exampleEn;
    }
    expect(found).toBe(`TEST example ${run}.`);
  });
});

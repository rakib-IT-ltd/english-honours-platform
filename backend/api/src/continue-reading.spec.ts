// "Continue where I left off" against a real, migrated PostgreSQL. Skipped unless
// CMS_TEST_DATABASE_URL is set. Rows use a per-run id and are removed afterwards.
import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from './database/prisma.service.js';
import { StudyService } from './study/study.service.js';

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('continue where I left off (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `cr-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const study = new StudyService(prisma);
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);

  const section = (name: string, sequence: number, status = 'PUBLISHED', bank = false) =>
    sql(
      `INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","publicationStatus","isQuestionBank","updatedAt") VALUES ($1,$2,$3,$4,$5::"PublicationStatus",$6,now())`,
      [id(name), id('book'), sequence, `Test ${name}`, status, bank],
    );
  /** Opens a section; `minutesAgo` orders the openings, `done` marks it finished. */
  const open = (user: string, name: string, minutesAgo: number, done = false) =>
    sql(
      `INSERT INTO "SectionProgress" ("userId","sectionId","openedAt","completedAt") VALUES ($1,$2,now() - ($3 || ' minutes')::interval,$4)`,
      [user, id(name), String(minutesAgo), done ? new Date() : null],
    );
  const clear = (user: string) => sql(`DELETE FROM "SectionProgress" WHERE "userId" = $1`, [user]);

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
    await section('one', 1);
    await section('two', 2);
    await section('three', 3);
    await section('hidden', 4, 'DRAFT');
    await section('bank', 5, 'PUBLISHED', true);
  });

  afterAll(async () => {
    await sql(`DELETE FROM "SectionProgress" WHERE "sectionId" LIKE $1`, [`cr-${run}-%`]);
    await sql(`DELETE FROM "BookSection" WHERE "id" LIKE $1`, [`cr-${run}-%`]);
    await sql(`DELETE FROM "Book" WHERE "id" LIKE $1`, [`cr-${run}-%`]);
    await sql(`DELETE FROM "Course" WHERE "id" LIKE $1`, [`cr-${run}-%`]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('offers nothing until a section has been opened', async () => {
    expect(await study.continueReading(id('nobody'))).toEqual({ current: null });
  });

  it('offers the section opened last, with how far the book has come', async () => {
    const user = id('u1');
    await open(user, 'one', 30, true);
    await open(user, 'two', 5);
    const { current } = await study.continueReading(user);
    expect(current).toMatchObject({
      sectionId: id('two'),
      bookId: id('book'),
      bookTitleEn: 'Test Book',
      completedSections: 1,
      totalSections: 3, // the draft section and the question bank are not parts to read
      allDone: false,
    });
  });

  it('moves on to the next unfinished part once the last one is finished', async () => {
    const user = id('u2');
    await open(user, 'one', 30, true);
    await open(user, 'two', 5, true);
    expect((await study.continueReading(user)).current?.sectionId).toBe(id('three'));
  });

  it('ignores the question bank and hidden sections, and says when the whole book is done', async () => {
    const user = id('u3');
    await open(user, 'one', 40, true);
    await open(user, 'two', 30, true);
    await open(user, 'three', 20, true);
    await open(user, 'bank', 1);
    await open(user, 'hidden', 2);
    const { current } = await study.continueReading(user);
    expect(current).toMatchObject({ sectionId: id('three'), completedSections: 3, allDone: true });
    await clear(user);
  });
});

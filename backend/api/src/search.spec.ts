// Public search: the text cleaning (no database) and what it may and may not find (real database).
// The database part is skipped unless CMS_TEST_DATABASE_URL is set; its rows are removed afterwards.
import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from './database/prisma.service.js';
import { SearchService, cleanQuery, snippetAround } from './search/search.service.js';

describe('cleaning a search (no database)', () => {
  it('collapses spaces, caps the length and removes LIKE wildcards', () => {
    expect(cleanQuery('  green   light ')).toBe('green light');
    expect(cleanQuery('100%_sure\\')).toBe('100 sure');
    expect(cleanQuery('x'.repeat(200))).toHaveLength(80);
    expect(cleanQuery(undefined)).toBe('');
  });

  it('cuts a snippet around the match and marks what was cut', () => {
    const text = `${'a '.repeat(80)}NEEDLE${' b'.repeat(80)}`;
    const snippet = snippetAround(text, 'needle');
    expect(snippet).toContain('NEEDLE');
    expect(snippet.startsWith('…')).toBe(true);
    expect(snippet.endsWith('…')).toBe(true);
    expect(snippetAround('Short text here', 'text')).toBe('Short text here');
  });
});

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('searching published material (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `sr-${run}-${name}`;
  const word = `zqx${run}`; // a word nothing else contains
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const search = new SearchService(prisma);
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);

  const book = (name: string, status: string, title: string) =>
    sql(
      `INSERT INTO "Book" ("id","courseId","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$3,$4::"PublicationStatus",now())`,
      [id(name), id('course'), title, status],
    );
  let nextSequence = 0;
  const section = (name: string, bookName: string, status: string, title: string, bank = false) =>
    sql(
      `INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","publicationStatus","isQuestionBank","updatedAt") VALUES ($1,$2,$3,$4,$5::"PublicationStatus",$6,now())`,
      [id(name), id(bookName), (nextSequence += 1), title, status, bank],
    );
  let nextItem = 0;
  const unit = async (
    name: string,
    sectionName: string,
    opts: { status: string; text: string; note?: string; archived?: boolean; language?: string },
  ) => {
    await sql(
      `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","archivedAt","updatedAt") VALUES ($1,$2,'QUESTION_ANSWER'::"StudyResourceKind",$3,$4,now())`,
      [id(name), id(sectionName), (nextItem += 1), opts.archived ? new Date() : null],
    );
    await sql(
      `INSERT INTO "ContentRevision" ("id","itemId","language","versionNumber","text","note","status","publishedAt","updatedAt") VALUES ($1,$2,$3,1,$4,$5,$6::"RevisionStatus",now(),now())`,
      [
        id(`${name}-rev`),
        id(name),
        opts.language ?? 'en',
        opts.text,
        opts.note ?? null,
        opts.status,
      ],
    );
  };

  const writer = (name: string, status: string) =>
    sql(
      `INSERT INTO "Writer" ("id","slug","name","fullName","sortName","nationality","occupation","intro","periods","categories","status","publishedAt","updatedAt")
       VALUES ($1,$2,$3,$3,$3,'TESTLAND','Test writer','TEST intro',ARRAY['MODERN']::"LiteraryPeriod"[],ARRAY['POET']::"WriterCategory"[],$4::"WriterStatus",now(),now())`,
      [id(name), `sr-${run}-${name}`, `TEST ${word} ${name}`, status],
    );
  const work = (name: string, writerName: string, status: string) =>
    sql(
      `INSERT INTO "WriterWork" ("id","writerId","slug","title","genre","status","updatedAt")
       VALUES ($1,$2,$3,$4,'POETRY'::"WorkGenre",$5::"WriterStatus",now())`,
      [id(name), id(writerName), `sr-${run}-${name}`, `TEST ${word} ${name}`, status],
    );

  beforeAll(async () => {
    await raw.connect();
    await sql("SET session_replication_role = 'replica'");
    await writer('w-live', 'PUBLISHED');
    await writer('w-draft', 'DRAFT');
    await work('k-live', 'w-live', 'PUBLISHED');
    await work('k-draft', 'w-live', 'DRAFT');
    await work('k-of-draft-writer', 'w-draft', 'PUBLISHED');
    await sql(
      `INSERT INTO "Course" ("id","syllabusId","code","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$1,'Test course','PUBLISHED',now())`,
      [id('course'), id('syllabus')],
    );
    await book('live', 'PUBLISHED', `Test ${word} Book`);
    await book('draft', 'DRAFT', `Draft ${word} Book`);
    await section('s-live', 'live', 'PUBLISHED', `Chapter ${word}`);
    await section('s-draft', 'live', 'DRAFT', `Hidden ${word} chapter`);
    await section('bank', 'live', 'PUBLISHED', 'Questions', true);
    await section('s-in-draft-book', 'draft', 'PUBLISHED', `Chapter ${word} in draft book`);
    await unit('shown', 's-live', {
      status: 'PUBLISHED',
      text: `What is meant by ${word}?`,
      note: 'An answer.',
    });
    await unit('answer-hit', 'bank', {
      status: 'PUBLISHED',
      text: 'A question',
      note: `The answer mentions ${word.toUpperCase()}.`,
    });
    await unit('draft-text', 's-live', { status: 'DRAFT', text: `Draft ${word}` });
    await unit('archived', 's-live', {
      status: 'PUBLISHED',
      text: `Archived ${word}`,
      archived: true,
    });
    await unit('in-draft-section', 's-draft', { status: 'PUBLISHED', text: `Hidden ${word}` });
    await unit('in-draft-book', 's-in-draft-book', {
      status: 'PUBLISHED',
      text: `Draft book ${word}`,
    });
  });

  afterAll(async () => {
    await sql(`DELETE FROM "Writer" WHERE "id" LIKE $1`, [`sr-${run}-%`]);
    await sql(`DELETE FROM "ContentRevision" WHERE "id" LIKE $1`, [`sr-${run}-%`]);
    await sql(`DELETE FROM "StudyItem" WHERE "id" LIKE $1`, [`sr-${run}-%`]);
    await sql(`DELETE FROM "BookSection" WHERE "id" LIKE $1`, [`sr-${run}-%`]);
    await sql(`DELETE FROM "Book" WHERE "id" LIKE $1`, [`sr-${run}-%`]);
    await sql(`DELETE FROM "Course" WHERE "id" LIKE $1`, [`sr-${run}-%`]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('finds published writers and their published works only', async () => {
    const result = await search.search(word);
    expect(result.writers.map((w) => w.slug)).toEqual([`sr-${run}-w-live`]);
    expect(result.works.map((w) => w.slug)).toEqual([`sr-${run}-k-live`]);
    expect(result.works[0]?.writerSlug).toBe(`sr-${run}-w-live`);
  });

  it('finds published books, sections and units, and never a draft, archived or hidden one', async () => {
    const result = await search.search(word);
    expect(result.books.map((b) => b.id)).toEqual([id('live')]);
    expect(result.sections.map((s) => s.id)).toEqual([id('s-live')]);
    expect(result.items.map((i) => i.itemId).sort()).toEqual(
      [id('shown'), id('answer-hit')].sort(),
    );
  });

  it('matches in either letter case and in the answer, and says where it matched', async () => {
    const result = await search.search(word.toUpperCase());
    const byId = new Map(result.items.map((item) => [item.itemId, item]));
    expect(byId.get(id('shown'))).toMatchObject({ field: 'text', bookId: id('live') });
    expect(byId.get(id('answer-hit'))).toMatchObject({ field: 'note', isQuestionBank: true });
    expect(byId.get(id('answer-hit'))?.snippet).toContain('mentions');
  });

  it('answers a too-short or empty search with nothing', async () => {
    expect(await search.search('a')).toMatchObject({ books: [], sections: [], items: [] });
    expect(await search.search('   ')).toMatchObject({ items: [] });
    expect(await search.search('%%')).toMatchObject({ items: [] });
  });
});

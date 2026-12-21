// Reader suggestions: rules (no database) and the whole flow against a real, migrated PostgreSQL.
// The database part is skipped unless CMS_TEST_DATABASE_URL is set. Rows use a per-run id.
import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminActor } from './admin/actor.js';
import { PrismaService } from './database/prisma.service.js';
import {
  SubmissionLimiter,
  parseDecision,
  parseListFilter,
  parseSubmission,
} from './suggestions/suggestion-rules.js';
import { SuggestionsService } from './suggestions/suggestions.service.js';

describe('checking what a reader sends (no database)', () => {
  it('accepts a normal suggestion and trims it', () => {
    expect(
      parseSubmission({
        bookId: 'b1',
        sectionId: 's1',
        kind: 'SUMMARY',
        message: '  The second paragraph has a typing mistake.  ',
        contact: '  Test Reader ',
      }),
    ).toEqual({
      bookId: 'b1',
      sectionId: 's1',
      kind: 'SUMMARY',
      message: 'The second paragraph has a typing mistake.',
      contact: 'Test Reader',
      robot: false,
    });
    // Bangla text is fine
    expect(parseSubmission({ bookId: 'b1', message: 'এখানে একটি ভুল আছে।' }).message).toBe(
      'এখানে একটি ভুল আছে।',
    );
  });

  it('refuses a missing book, a bad kind, and fields only the server may set', () => {
    expect(() => parseSubmission({ message: 'Hello there' })).toThrow(BadRequestException);
    expect(() => parseSubmission({ bookId: 'b1', message: 'Hello there', kind: 'NOPE' })).toThrow(
      BadRequestException,
    );
    for (const field of ['status', 'reviewedById', 'reviewNote', 'id', 'createdAt']) {
      expect(() => parseSubmission({ bookId: 'b1', message: 'Hello there', [field]: 'x' })).toThrow(
        BadRequestException,
      );
    }
    expect(() => parseSubmission('text')).toThrow(BadRequestException);
  });

  it('refuses text that is too short, too long, or full of links', () => {
    expect(() => parseSubmission({ bookId: 'b1', message: '  hi ' })).toThrow(
      UnprocessableEntityException,
    );
    expect(() => parseSubmission({ bookId: 'b1', message: 'x'.repeat(3001) })).toThrow(
      UnprocessableEntityException,
    );
    expect(() =>
      parseSubmission({
        bookId: 'b1',
        message: 'see http://a.example http://b.example http://c.example',
      }),
    ).toThrow(UnprocessableEntityException);
    expect(() =>
      parseSubmission({ bookId: 'b1', message: 'A fine message', contact: 'x'.repeat(201) }),
    ).toThrow(UnprocessableEntityException);
  });

  it('notices a robot through the hidden field', () => {
    expect(
      parseSubmission({ bookId: 'b1', message: 'Buy cheap things', website: 'http://x' }).robot,
    ).toBe(true);
    expect(parseSubmission({ bookId: 'b1', message: 'A real suggestion', website: '' }).robot).toBe(
      false,
    );
  });

  it('checks the Owner decision and the inbox filters', () => {
    expect(parseDecision({ status: 'ACCEPTED' })).toEqual({
      status: 'ACCEPTED',
      reviewNote: undefined,
    });
    expect(parseDecision({ status: 'REJECTED', reviewNote: '  not needed ' }).reviewNote).toBe(
      'not needed',
    );
    expect(parseDecision({ status: 'PENDING', reviewNote: null }).reviewNote).toBeNull();
    expect(() => parseDecision({ status: 'DONE' })).toThrow(BadRequestException);
    expect(parseListFilter({ status: 'PENDING', page: '2' })).toMatchObject({
      status: 'PENDING',
      skip: 25,
      take: 25,
    });
    expect(() => parseListFilter({ status: 'x' })).toThrow(BadRequestException);
    expect(() => parseListFilter({ page: '0' })).toThrow(BadRequestException);
  });

  it('lets one address send only a few suggestions in a short time', () => {
    let time = 0;
    const limiter = new SubmissionLimiter(3, 1000, () => time);
    expect([1, 2, 3, 4].map(() => limiter.allow('a'))).toEqual([true, true, true, false]);
    expect(limiter.allow('b')).toBe(true); // another visitor is not affected
    time = 1500;
    expect(limiter.allow('a')).toBe(true); // the window has passed
  });
});

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('suggestions (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `sg-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const service = new SuggestionsService(prisma);
  const owner: AdminActor = {
    id: id('owner'),
    email: `${id('owner')}@example.test`,
    displayName: 'Owner',
    role: 'OWNER',
  };
  const editor: AdminActor = { ...owner, id: id('editor'), role: 'EDITOR' };
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);
  const uni = id('uni');
  const prog = id('prog');
  const level = id('level');
  const session = id('session');
  const syllabus = id('syllabus');
  const course = id('course');
  const book = id('book');
  const draftBook = id('draftbook');
  const section = id('section');
  const otherSection = id('othersection');
  const draftSection = id('draftsection');

  beforeAll(async () => {
    await raw.connect();
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt") VALUES ($1,$1,$2,'OWNER'::"UserRole",now())`,
      [owner.id, owner.email],
    );
    await sql(
      `INSERT INTO "University" ("id","nameEn","code","updatedAt") VALUES ($1,'Test University',$1,now())`,
      [uni],
    );
    await sql(
      `INSERT INTO "AcademicLevel" ("id","code","nameEn","sequence","updatedAt") VALUES ($1,$1,'Test Year',9000+floor(random()*900)::int,now())`,
      [level],
    );
    await sql(
      `INSERT INTO "AcademicProgram" ("id","universityId","departmentId","code","programmeType","nameEn","updatedAt") VALUES ($1,$2,$2,$1,'HONOURS','Test Program',now())`,
      [prog, uni],
    );
    await sql(`INSERT INTO "ProgramLevel" ("programId","levelId") VALUES ($1,$2)`, [prog, level]);
    await sql(
      `INSERT INTO "AcademicSession" ("id","universityId","label","startYear","endYear","updatedAt") VALUES ($1,$2,'TEST',2000,2001,now())`,
      [session, uni],
    );
    await sql(
      `INSERT INTO "Syllabus" ("id","universityId","academicProgramId","academicLevelId","academicSessionId","versionLabel","updatedAt") VALUES ($1,$2,$3,$4,$5,'TEST',now())`,
      [syllabus, uni, prog, level, session],
    );
    await sql(
      `INSERT INTO "Course" ("id","syllabusId","code","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$1,'Test course','PUBLISHED',now())`,
      [course, syllabus],
    );
    await sql(
      `INSERT INTO "Book" ("id","courseId","titleEn","publicationStatus","updatedAt") VALUES ($1,$3,'Test Book','PUBLISHED',now()),($2,$3,'Draft Book','DRAFT',now())`,
      [book, draftBook, course],
    );
    await sql(
      `INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","publicationStatus","updatedAt") VALUES ($1,$4,1,'Test Section','PUBLISHED',now()),($2,$5,1,'Elsewhere','PUBLISHED',now()),($3,$4,2,'Draft section','DRAFT',now())`,
      [section, otherSection, draftSection, book, draftBook],
    );
  });

  afterAll(async () => {
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = $1`, [owner.id]);
    await sql(`DELETE FROM "Suggestion" WHERE "bookId" IN ($1,$2)`, [book, draftBook]);
    await sql(`DELETE FROM "BookSection" WHERE "id" IN ($1,$2,$3)`, [
      section,
      otherSection,
      draftSection,
    ]);
    await sql(`DELETE FROM "Book" WHERE "id" IN ($1,$2)`, [book, draftBook]);
    await sql(`DELETE FROM "Course" WHERE "id" = $1`, [course]);
    await sql(`DELETE FROM "Syllabus" WHERE "id" = $1`, [syllabus]);
    await sql(`DELETE FROM "AcademicSession" WHERE "id" = $1`, [session]);
    await sql(`DELETE FROM "ProgramLevel" WHERE "programId" = $1`, [prog]);
    await sql(`DELETE FROM "AcademicProgram" WHERE "id" = $1`, [prog]);
    await sql(`DELETE FROM "AcademicLevel" WHERE "id" = $1`, [level]);
    await sql(`DELETE FROM "University" WHERE "id" = $1`, [uni]);
    await sql(`DELETE FROM "User" WHERE "id" = $1`, [owner.id]);
    await raw.end();
    await prisma.$disconnect();
  });

  const submit = (message: string, extra: Record<string, unknown> = {}) =>
    service.submit(parseSubmission({ bookId: book, message, ...extra }));

  it('stores a suggestion as pending, apart from study content', async () => {
    await submit('The summary of this book has a mistake.', {
      sectionId: section,
      kind: 'SUMMARY',
    });
    const { rows } = await sql(`SELECT * FROM "Suggestion" WHERE "bookId" = $1`, [book]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'PENDING', sectionId: section, kind: 'SUMMARY' });
    expect(rows[0].createdAt).toBeInstanceOf(Date);
    expect(rows[0].reviewedAt).toBeNull();
    // no study content was touched or created
    const revisions = await sql(
      `SELECT count(*)::int AS n FROM "ContentRevision" WHERE "itemId" IN (SELECT "id" FROM "StudyItem" WHERE "sectionId" = $1)`,
      [section],
    );
    expect(revisions.rows[0].n).toBe(0);
  });

  it('refuses a book or section that is not public, or a section of another book', async () => {
    await expect(
      service.submit(parseSubmission({ bookId: draftBook, message: 'About a draft book' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.submit(parseSubmission({ bookId: id('nope'), message: 'About a missing book' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      submit('Wrong section for this book', { sectionId: otherSection }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
    await expect(
      submit('A draft section is not public', { sectionId: draftSection }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('stores nothing for a robot', async () => {
    const before = (
      await sql(`SELECT count(*)::int AS n FROM "Suggestion" WHERE "bookId" = $1`, [book])
    ).rows[0].n;
    await submit('Cheap watches for sale', { website: 'http://spam.example' });
    const after = (
      await sql(`SELECT count(*)::int AS n FROM "Suggestion" WHERE "bookId" = $1`, [book])
    ).rows[0].n;
    expect(after).toBe(before);
  });

  it('the database itself refuses an empty message and a decision without a reviewer', async () => {
    await expect(
      sql(
        `INSERT INTO "Suggestion" ("id","bookId","message","updatedAt") VALUES ($1,$2,'   ',now())`,
        [id('empty'), book],
      ),
    ).rejects.toThrow();
    await expect(
      sql(
        `INSERT INTO "Suggestion" ("id","bookId","message","status","updatedAt") VALUES ($1,$2,'Looks fine to me','ACCEPTED',now())`,
        [id('norev'), book],
      ),
    ).rejects.toThrow();
  });

  it('only the Owner can read the inbox or decide', async () => {
    const first = (await sql(`SELECT "id" FROM "Suggestion" WHERE "bookId" = $1 LIMIT 1`, [book]))
      .rows[0].id as string;
    await expect(service.list(editor, parseListFilter({}))).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(service.get(editor, first)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.filterOptions(editor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.decide(editor, first, parseDecision({ status: 'ACCEPTED' })),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const status = (await sql(`SELECT "status" FROM "Suggestion" WHERE "id" = $1`, [first])).rows[0]
      .status;
    expect(status).toBe('PENDING');
  });

  it('lists with context and filters by year, subject, book, section, kind and status', async () => {
    await submit('A second note about the whole book.');
    const all = await service.list(owner, parseListFilter({ bookId: book }));
    expect(all.total).toBe(2);
    expect(all.items[0]).toMatchObject({
      status: 'PENDING',
      level: { id: level, nameEn: 'Test Year' },
      course: { id: course },
      book: { id: book, titleEn: 'Test Book' },
    });
    const byLevel = await service.list(owner, parseListFilter({ levelId: level }));
    expect(byLevel.total).toBe(2);
    expect((await service.list(owner, parseListFilter({ levelId: id('other') }))).total).toBe(0);
    expect((await service.list(owner, parseListFilter({ courseId: course }))).total).toBe(2);
    expect(
      (await service.list(owner, parseListFilter({ bookId: book, sectionId: section }))).total,
    ).toBe(1);
    expect(
      (await service.list(owner, parseListFilter({ bookId: book, kind: 'SUMMARY' }))).total,
    ).toBe(1);
    expect(
      (await service.list(owner, parseListFilter({ bookId: book, status: 'ACCEPTED' }))).total,
    ).toBe(0);
    const options = await service.filterOptions(owner);
    expect(options.levels.map((l) => l.id)).toContain(level);
    expect(options.books.map((b) => b.id)).toContain(book);
    expect(options.sections.map((s) => s.id)).toContain(section);
  });

  it('the Owner decides by hand; accepting changes no study content', async () => {
    const target = (
      await service.list(owner, parseListFilter({ bookId: book, sectionId: section }))
    ).items[0]!;
    const accepted = await service.decide(
      owner,
      target.id,
      parseDecision({ status: 'ACCEPTED', reviewNote: 'Good catch' }),
    );
    expect(accepted).toMatchObject({ status: 'ACCEPTED', reviewNote: 'Good catch' });
    expect(accepted.reviewedAt).toBeInstanceOf(Date);
    const implemented = await service.decide(
      owner,
      target.id,
      parseDecision({ status: 'IMPLEMENTED' }),
    );
    expect(implemented).toMatchObject({ status: 'IMPLEMENTED', reviewNote: 'Good catch' });
    const reopened = await service.decide(
      owner,
      target.id,
      parseDecision({ status: 'PENDING', reviewNote: null }),
    );
    expect(reopened).toMatchObject({ status: 'PENDING', reviewNote: null, reviewedAt: null });
    // every decision is in the audit trail
    const events = await sql(
      `SELECT "fromStatus","toStatus" FROM "ContentEvent" WHERE "entityType" = 'SUGGESTION' AND "entityId" = $1 ORDER BY "createdAt"`,
      [target.id],
    );
    expect(events.rows.map((e) => `${e.fromStatus}>${e.toStatus}`)).toEqual([
      'PENDING>ACCEPTED',
      'ACCEPTED>IMPLEMENTED',
      'IMPLEMENTED>PENDING',
    ]);
    // study content is untouched
    const touched = await sql(
      `SELECT count(*)::int AS n FROM "ContentRevision" WHERE "itemId" IN (SELECT "id" FROM "StudyItem" WHERE "sectionId" IN ($1,$2))`,
      [section, otherSection],
    );
    expect(touched.rows[0].n).toBe(0);
    await expect(
      service.decide(owner, id('missing'), parseDecision({ status: 'ACCEPTED' })),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

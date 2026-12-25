// Structure editing (books and sections) against a real, migrated PostgreSQL.
// Skipped unless CMS_TEST_DATABASE_URL is set. Rows use a per-run id and are removed afterwards.
import { randomBytes } from 'node:crypto';
import type { ConfigService } from '@nestjs/config';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminActor } from './admin/actor.js';
import { StructureService, checkBookPatch, checkSectionPatch } from './admin/structure.service.js';
import { PrismaService } from './database/prisma.service.js';
import { StudyService } from './study/study.service.js';
import { SyncService } from './sync/sync.service.js';

describe('checking edited details (no database)', () => {
  it('trims, turns empty optional fields into none, and keeps the English title required', () => {
    expect(
      checkBookPatch({
        titleEn: '  A Title ',
        author: '   ',
        genre: 'Essay',
        publicationYear: 1837,
      }),
    ).toEqual({ titleEn: 'A Title', author: null, genre: 'Essay', publicationYear: 1837 });
    expect(() => checkBookPatch({ titleEn: '  ' })).toThrow(UnprocessableEntityException);
    expect(() => checkBookPatch({ titleEn: 'x'.repeat(301) })).toThrow(
      UnprocessableEntityException,
    );
    expect(() => checkBookPatch({ publicationYear: 99 })).toThrow(UnprocessableEntityException);
    expect(() => checkBookPatch({ publicationYear: 2020.5 })).toThrow(UnprocessableEntityException);
    expect(checkBookPatch({ publicationYear: null })).toEqual({ publicationYear: null });
    // only the fields that were sent are touched
    expect(checkBookPatch({ genre: 'Novel' })).toEqual({ genre: 'Novel' });
    expect(checkSectionPatch({ titleBn: 'শিরোনাম', subtitleEn: '' })).toEqual({
      titleBn: 'শিরোনাম',
      subtitleEn: null,
    });
    expect(() => checkSectionPatch({ titleEn: '' })).toThrow(UnprocessableEntityException);
  });
});

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('structure editing (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `sx-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const structure = new StructureService(prisma);
  const study = new StudyService(prisma);
  const owner: AdminActor = {
    id: id('owner'),
    email: `${id('owner')}@example.test`,
    displayName: 'Owner',
    role: 'OWNER',
  };
  const editor: AdminActor = { ...owner, id: id('editor'), role: 'EDITOR' };
  const course = id('course');
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);

  beforeAll(async () => {
    await raw.connect();
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt") VALUES ($1,$1,$2,'OWNER'::"UserRole",now())`,
      [owner.id, owner.email],
    );
    await sql(
      `INSERT INTO "Course" ("id","syllabusId","code","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$1,'Test course','PUBLISHED',now())`,
      [course, id('syllabus')],
    );
  });

  afterAll(async () => {
    const like = `sx-${run}-%`;
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = $1`, [owner.id]);
    await sql(
      `DELETE FROM "StudyItem" WHERE "sectionId" IN (SELECT "id" FROM "BookSection" WHERE "bookId" IN (SELECT "id" FROM "Book" WHERE "courseId" = $1))`,
      [course],
    );
    await sql(
      `DELETE FROM "BookSection" WHERE "bookId" IN (SELECT "id" FROM "Book" WHERE "courseId" = $1)`,
      [course],
    );
    await sql(`DELETE FROM "Book" WHERE "courseId" = $1`, [course]);
    await sql(`DELETE FROM "Course" WHERE "id" LIKE $1`, [like]);
    await sql(`DELETE FROM "User" WHERE "id" = $1`, [owner.id]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('only the Owner may edit the structure', async () => {
    await expect(structure.tree(editor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(structure.createBook(editor, course, { titleEn: 'x' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(structure.moveSection(editor, 'x', 'up')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(structure.setSectionStatus(editor, 'x', 'PUBLISHED')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('adds a book as a draft, edits it safely, and keeps a trail of what changed', async () => {
    const book = await structure.createBook(owner, course, {
      titleEn: '  Test Book  ',
      genre: 'Essay',
    });
    expect(book).toMatchObject({ titleEn: 'Test Book', publicationStatus: 'DRAFT', sequence: 1 });
    await expect(
      structure.createBook(owner, id('missing'), { titleEn: 'x' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(structure.createBook(owner, course, { genre: 'no title' })).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    expect((await structure.createBook(owner, course, { titleEn: 'Second' })).sequence).toBe(2);

    const edited = await structure.updateBook(
      owner,
      book.id,
      { author: 'Test Author', titleBn: 'পরীক্ষা' },
      book.updatedAt.toISOString(),
    );
    expect(edited).toMatchObject({
      author: 'Test Author',
      titleBn: 'পরীক্ষা',
      titleEn: 'Test Book',
    });
    // a stale copy is refused and changes nothing
    await expect(
      structure.updateBook(
        owner,
        book.id,
        { author: 'Someone else' },
        book.updatedAt.toISOString(),
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect((await structure.book(owner, book.id)).author).toBe('Test Author');
    await expect(
      structure.updateBook(owner, book.id, {}, edited.updatedAt.toISOString()),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      structure.updateBook(owner, id('none'), { genre: 'x' }, edited.updatedAt.toISOString()),
    ).rejects.toBeInstanceOf(NotFoundException);

    const trail = await prisma.contentEvent.findMany({
      where: { entityType: 'BOOK', entityId: book.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(trail.map((event) => event.action)).toEqual(['BOOK_CREATED', 'BOOK_UPDATED']);
    expect(trail[1]?.comment).toBe('titleBn, author'); // which fields, never a silent change
  });

  it('adds, reorders and retitles sections; nothing is ever deleted', async () => {
    const book = await structure.createBook(owner, course, { titleEn: 'Book with sections' });
    const a = await structure.createSection(owner, book.id, { titleEn: 'One' });
    const b = await structure.createSection(owner, book.id, {
      titleEn: 'Two',
      subtitleEn: ' sub ',
    });
    const c = await structure.createSection(owner, book.id, { titleEn: 'Three' });
    expect([a.sequence, b.sequence, c.sequence]).toEqual([1, 2, 3]);
    expect(b.subtitleEn).toBe('sub');
    expect(a).toMatchObject({ publicationStatus: 'DRAFT', isSample: false });
    const order = async () =>
      (await structure.book(owner, book.id)).sections
        .filter((section) => !section.isQuestionBank)
        .map((section) => section.titleEn);
    // Every book has one question bank, and it stays after the reading sections.
    const all = (await structure.book(owner, book.id)).sections;
    expect(all.filter((section) => section.isQuestionBank)).toHaveLength(1);
    expect(all.at(-1)).toMatchObject({ isQuestionBank: true, sequence: 4 });

    await structure.moveSection(owner, c.id, 'up');
    expect(await order()).toEqual(['One', 'Three', 'Two']);
    await structure.moveSection(owner, a.id, 'down');
    expect(await order()).toEqual(['Three', 'One', 'Two']);
    await expect(structure.moveSection(owner, c.id, 'up')).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(structure.moveSection(owner, b.id, 'down')).rejects.toBeInstanceOf(
      ConflictException,
    );
    // numbers stay 1..n, no gaps or duplicates
    expect((await structure.book(owner, book.id)).sections.map((s) => s.sequence)).toEqual([
      1, 2, 3, 4,
    ]);

    const edited = await structure.updateSection(
      owner,
      a.id,
      { titleEn: 'One (revised)' },
      (await prisma.bookSection.findUniqueOrThrow({ where: { id: a.id } })).updatedAt.toISOString(),
    );
    expect(edited.titleEn).toBe('One (revised)');
    await expect(
      structure.updateSection(owner, a.id, { titleEn: 'stale' }, a.updatedAt.toISOString()),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(
      (
        await prisma.contentEvent.findMany({ where: { entityType: 'SECTION', entityId: a.id } })
      ).map((event) => event.action),
    ).toEqual(expect.arrayContaining(['SECTION_CREATED', 'SECTION_MOVED', 'SECTION_UPDATED']));
  });

  it('students see a section only when its book and section are published', async () => {
    const book = await structure.createBook(owner, course, { titleEn: 'Visibility book' });
    const section = await structure.createSection(owner, book.id, { titleEn: 'Visible later' });
    await sql(
      `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","textEn","updatedAt") VALUES ($1,$2,'SUMMARY'::"StudyResourceKind",1,'Legacy',now())`,
      [id('item'), section.id],
    );
    const visible = async () => {
      try {
        await study.getSection(section.id);
        return true;
      } catch {
        return false;
      }
    };
    expect(await visible()).toBe(false); // everything is a draft

    const before = (await prisma.bookSection.findUniqueOrThrow({ where: { id: section.id } }))
      .contentUpdatedAt;
    await structure.setSectionStatus(owner, section.id, 'PUBLISHED');
    expect(await visible()).toBe(false); // the book is still a draft
    expect(
      (
        await prisma.bookSection.findUniqueOrThrow({ where: { id: section.id } })
      ).contentUpdatedAt.getTime(),
    ).toBeGreaterThan(before.getTime());

    await structure.setBookStatus(owner, book.id, 'PUBLISHED');
    expect(await visible()).toBe(true);
    await expect(structure.setBookStatus(owner, book.id, 'PUBLISHED')).rejects.toBeInstanceOf(
      ConflictException,
    );

    await structure.setSectionStatus(owner, section.id, 'IN_REVIEW'); // hiding again
    expect(await visible()).toBe(false);
    const trail = await prisma.contentEvent.findMany({
      where: { entityType: 'SECTION', entityId: section.id, action: 'STATUS_CHANGED' },
      orderBy: { createdAt: 'asc' },
    });
    expect(trail.map((event) => `${event.fromStatus}>${event.toStatus}`)).toEqual([
      'DRAFT>PUBLISHED',
      'PUBLISHED>IN_REVIEW',
    ]);
  });

  it("a book's question bank is hidden until it has a question, and is never a reading neighbour", async () => {
    const book = await structure.createBook(owner, course, { titleEn: 'Question bank book' });
    const section = await structure.createSection(owner, book.id, { titleEn: 'Reading part' });
    await sql(
      `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","textEn","updatedAt") VALUES ($1,$2,'SUMMARY'::"StudyResourceKind",1,'Legacy',now())`,
      [id('qb-summary'), section.id],
    );
    const sync = new SyncService(prisma);
    await structure.setSectionStatus(owner, section.id, 'PUBLISHED');
    await structure.setBookStatus(owner, book.id, 'PUBLISHED');
    const bank = (await structure.book(owner, book.id)).sections.find((s) => s.isQuestionBank);
    expect(bank).toBeDefined();

    const listed = async () => (await study.listSections(book.id)).map((s) => s.id);
    expect(await listed()).toEqual([section.id]); // empty bank: not offered
    expect((await sync.manifest(book.id, [])).sections.map((s) => s.id)).toEqual([section.id]);

    await sql(
      `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","textEn","updatedAt") VALUES ($1,$2,'QUESTION_ANSWER'::"StudyResourceKind",1,'Legacy question',now())`,
      [id('question'), bank?.id],
    );
    await sql(
      `INSERT INTO "ContentRevision" ("id","itemId","language","versionNumber","text","status","origin","updatedAt")
       VALUES ($1,$2,'en',1,'A question','PUBLISHED'::"RevisionStatus",'HUMAN'::"RevisionOrigin",now())`,
      [id('question-rev'), id('question')],
    );
    expect(await listed()).toEqual([section.id, bank?.id]);
    expect((await sync.manifest(book.id, [])).sections.map((s) => s.id)).toEqual([
      section.id,
      bank?.id,
    ]);
    // reading the last part never leads into the bank
    expect((await study.getSection(section.id)).nextSectionId).toBeNull();
    const resource = await study.listResource(book.id, 'QUESTION_ANSWER');
    expect(resource).toHaveLength(1);
    expect(resource[0]).toMatchObject({ id: bank?.id, isQuestionBank: true });
    await expect(structure.moveSection(owner, bank?.id ?? '', 'up')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('the sync manifest lists only public sections, refreshes neighbours, and names removed ids', async () => {
    const sync = new SyncService(prisma);
    const book = await structure.createBook(owner, course, { titleEn: 'Sync book' });
    const a = await structure.createSection(owner, book.id, { titleEn: 'Sync A' });
    const b = await structure.createSection(owner, book.id, { titleEn: 'Sync B' });
    await structure.setSectionStatus(owner, a.id, 'PUBLISHED');
    await expect(sync.manifest(book.id, [])).rejects.toBeInstanceOf(NotFoundException); // book is a draft
    await structure.setBookStatus(owner, book.id, 'PUBLISHED');

    let manifest = await sync.manifest(book.id, [a.id, b.id, 'unknown-id']);
    expect(manifest.sections.map((section) => section.id)).toEqual([a.id]);
    // b is a draft: it is reported removed only because the device named it, and is never listed
    expect(manifest.removed.sort()).toEqual([b.id, 'unknown-id'].sort());
    expect((await sync.manifest(book.id, [])).removed).toEqual([]);

    // publishing B changes A's "next section" link, so A must show as changed too
    const aBefore = manifest.sections[0]!.contentUpdatedAt;
    await new Promise((resolve) => setTimeout(resolve, 20));
    await structure.setSectionStatus(owner, b.id, 'PUBLISHED');
    manifest = await sync.manifest(book.id, [a.id, b.id]);
    expect(manifest.sections).toHaveLength(2);
    expect(manifest.sections[0]!.contentUpdatedAt > aBefore).toBe(true);
    expect(manifest.removed).toEqual([]);

    // hiding B again makes it a tombstone for devices that hold it
    await structure.setSectionStatus(owner, b.id, 'DRAFT');
    expect((await sync.manifest(book.id, [a.id, b.id])).removed).toEqual([b.id]);
  });

  it('lists every course with its books for the structure screen', async () => {
    const { courses } = await structure.tree(owner);
    const mine = courses.find((entry) => entry.id === course);
    expect(mine?.books.length).toBeGreaterThanOrEqual(3);
    expect(mine?.books[0]).toMatchObject({ sectionCount: expect.any(Number) });
  });
});

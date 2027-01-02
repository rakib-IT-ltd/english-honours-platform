// The Content Studio against a real, migrated PostgreSQL: custom sections, both languages, saving,
// reordering, deleting, publishing and what students then see. Skipped unless CMS_TEST_DATABASE_URL
// is set. Rows use a per-run id and are removed afterwards.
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
import { RevisionsService } from './admin/revisions.service.js';
import { ScopeService } from './admin/scope.service.js';
import { StructureService } from './admin/structure.service.js';
import { StudioService, isBlankHtml } from './admin/studio.service.js';
import { PrismaService } from './database/prisma.service.js';
import { StudyService } from './study/study.service.js';

describe('blank formatted text (no database)', () => {
  it('counts empty editor output as blank, and any visible words as content', () => {
    expect(isBlankHtml(null)).toBe(true);
    expect(isBlankHtml('')).toBe(true);
    expect(isBlankHtml('<p></p>')).toBe(true);
    expect(isBlankHtml('<p> <br> </p>')).toBe(true);
    expect(isBlankHtml('<p>Hello</p>')).toBe(false);
    expect(isBlankHtml('<p>বাংলা লেখা</p>')).toBe(false);
  });
});

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('content studio (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `st-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const scope = new ScopeService(prisma);
  const structure = new StructureService(prisma);
  const studio = new StudioService(prisma, structure, new RevisionsService(prisma, scope));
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

  const formatted =
    '<h2>Themes</h2><p><strong>Bold</strong>, <em>italic</em>, <u>underlined</u>, ' +
    '<span style="color: #b91c1c">red</span> and <mark>marked</mark> text with a ' +
    '<a href="https://example.com/x">link</a>.</p><ul><li>one</li><li>two</li></ul>' +
    '<table><tbody><tr><th>Word</th><td>Meaning</td></tr></tbody></table>';
  const bangla = '<p>সান্তিয়াগো একজন বৃদ্ধ জেলে। <strong>তার সাহস</strong> অসাধারণ।</p>';

  async function newBook(title: string, status: 'PUBLISHED' | 'DRAFT' = 'PUBLISHED') {
    const book = await structure.createBook(owner, course, { titleEn: title });
    if (status === 'PUBLISHED') await structure.setBookStatus(owner, book.id, 'PUBLISHED');
    return book;
  }
  const stamp = (saved: { revision: { updatedAt: Date } | null }) => {
    if (!saved.revision) throw new Error('nothing was saved');
    return saved.revision.updatedAt.toISOString();
  };
  const titles = async (bookId: string) =>
    (await studio.book(owner, bookId)).sections.map((section) => section.titleEn);
  const fresh = async (bookId: string, sectionId: string) => {
    const found = (await studio.book(owner, bookId)).sections.find((s) => s.id === sectionId);
    if (!found) throw new Error('section missing');
    return found;
  };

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
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = $1`, [owner.id]);
    const books = `SELECT "id" FROM "Book" WHERE "courseId" = $1`;
    const sections = `SELECT "id" FROM "BookSection" WHERE "bookId" IN (${books})`;
    const items = `SELECT "id" FROM "StudyItem" WHERE "sectionId" IN (${sections})`;
    await sql(`DELETE FROM "ContentRevision" WHERE "itemId" IN (${items})`, [course]);
    await sql(`DELETE FROM "StudyItem" WHERE "sectionId" IN (${sections})`, [course]);
    await sql(`DELETE FROM "BookSection" WHERE "bookId" IN (${books})`, [course]);
    await sql(`DELETE FROM "Book" WHERE "courseId" = $1`, [course]);
    await sql(`DELETE FROM "Course" WHERE "id" = $1`, [course]);
    await sql(`DELETE FROM "User" WHERE "id" = $1`, [owner.id]);
    await raw.end();
    await prisma.$disconnect();
  });

  it('is Owner only, for every action', async () => {
    const calls: Promise<unknown>[] = [
      studio.catalog(editor),
      studio.book(editor, 'x'),
      studio.createSection(editor, 'x', { titleEn: 'x' }),
      studio.renameSection(editor, 'x', { titleEn: 'y' }, new Date().toISOString()),
      studio.reorder(editor, 'x', []),
      studio.deleteSection(editor, 'x', true),
      studio.saveContent(editor, 'x', 'en', { html: '<p>x</p>', expectedUpdatedAt: null }),
      studio.publish(editor, 'x'),
      studio.unpublish(editor, 'x'),
    ];
    for (const call of calls) await expect(call).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('creates eight custom sections, then a ninth, renames, deletes and rearranges them', async () => {
    const book = await newBook('Custom sections');
    const names = [
      'Introduction',
      'Author Biography',
      'Summary',
      'Character Analysis',
      'Themes',
      'Critical Analysis',
      'Important Questions',
      'Additional Study Materials',
    ];
    const created = [];
    for (const name of names)
      created.push(await studio.createSection(owner, book.id, { titleEn: name }));
    expect(await titles(book.id)).toEqual(names);
    const ninth = await studio.createSection(owner, book.id, {
      titleEn: 'Ninth',
      titleBn: 'নবম',
    });
    expect((await studio.book(owner, book.id)).sections).toHaveLength(9);
    expect(ninth).toMatchObject({ publicationStatus: 'DRAFT', titleBn: 'নবম' });
    await expect(studio.createSection(owner, book.id, { titleEn: '  ' })).rejects.toBeInstanceOf(
      UnprocessableEntityException,
    );
    await expect(studio.createSection(owner, id('none'), { titleEn: 'x' })).rejects.toBeInstanceOf(
      NotFoundException,
    );

    // the question bank the book already has is never part of the Studio and stays last
    const bank = await prisma.bookSection.findFirstOrThrow({
      where: { bookId: book.id, isQuestionBank: true },
    });
    expect(bank.sequence).toBeGreaterThan(ninth.sequence);

    // rename: a stale page is refused
    const themes = created[4]!;
    const renamed = await studio.renameSection(
      owner,
      themes.id,
      { titleEn: 'Major Themes', titleBn: 'প্রধান বিষয়' },
      themes.updatedAt.toISOString(),
    );
    expect(renamed).toMatchObject({ titleEn: 'Major Themes', titleBn: 'প্রধান বিষয়' });
    await expect(
      studio.renameSection(owner, themes.id, { titleEn: 'Again' }, themes.updatedAt.toISOString()),
    ).rejects.toBeInstanceOf(ConflictException);

    // delete (needs confirmation) and the audit trail keeps a record
    const extra = created[7]!;
    await expect(studio.deleteSection(owner, extra.id, false)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await studio.deleteSection(owner, extra.id, true);
    expect(await titles(book.id)).not.toContain('Additional Study Materials');
    const trail = await prisma.contentEvent.findMany({
      where: { entityType: 'SECTION', entityId: extra.id, action: 'SECTION_DELETED' },
    });
    expect(trail).toHaveLength(1);
    await expect(studio.deleteSection(owner, extra.id, true)).rejects.toBeInstanceOf(
      NotFoundException,
    );

    // rearrange: the new order sticks, numbers stay unique, the bank stays last
    const before = (await studio.book(owner, book.id)).sections;
    const reversed = [...before].reverse().map((section) => section.id);
    const reordered = await studio.reorder(owner, book.id, reversed);
    expect(reordered.sections.map((section) => section.id)).toEqual(reversed);
    const after = (await studio.book(owner, book.id)).sections;
    expect(after.map((section) => section.id)).toEqual(reversed);
    expect(new Set(after.map((section) => section.sequence)).size).toBe(after.length);
    const bankAfter = await prisma.bookSection.findUniqueOrThrow({ where: { id: bank.id } });
    expect(bankAfter.sequence).toBeGreaterThan(Math.max(...after.map((s) => s.sequence)));
    // a list that is incomplete or repeats a section changes nothing
    await expect(studio.reorder(owner, book.id, reversed.slice(1))).rejects.toBeInstanceOf(
      ConflictException,
    );
    await expect(
      studio.reorder(owner, book.id, [reversed[0]!, ...reversed.slice(0, -1)]),
    ).rejects.toBeInstanceOf(ConflictException);
    expect((await studio.book(owner, book.id)).sections.map((s) => s.id)).toEqual(reversed);
  });

  it('keeps English and Bangla formatting through save, reload and edit; drafts stay private', async () => {
    const book = await newBook('Drafts and formatting');
    const section = await studio.createSection(owner, book.id, { titleEn: 'Summary' });

    const first = await studio.saveContent(owner, section.id, 'en', {
      html: formatted,
      expectedUpdatedAt: null,
    });
    expect(first.revision).toMatchObject({ status: 'DRAFT' });
    const bn = await studio.saveContent(owner, section.id, 'bn', {
      html: bangla,
      expectedUpdatedAt: null,
    });

    // close and reopen: everything is as saved
    const reopened = await fresh(book.id, section.id);
    const en = reopened.languages['en']?.working;
    expect(en?.html).toContain('<strong>Bold</strong>');
    expect(en?.html).toContain('<em>italic</em>');
    expect(en?.html).toContain('<u>underlined</u>');
    expect(en?.html).toMatch(/color:\s*#b91c1c/);
    expect(en?.html).toContain('<mark>marked</mark>');
    expect(en?.html).toContain('<table>');
    expect(en?.html).toContain('href="https://example.com/x"');
    expect(reopened.languages['bn']?.working?.html).toContain('সান্তিয়াগো একজন বৃদ্ধ জেলে');
    expect(reopened.languages['bn']?.working?.html).toContain('<strong>তার সাহস</strong>');

    // saving again needs the time of the version it started from (two tabs cannot overwrite)
    await expect(
      studio.saveContent(owner, section.id, 'en', { html: '<p>x</p>', expectedUpdatedAt: null }),
    ).rejects.toBeInstanceOf(BadRequestException);
    const again = await studio.saveContent(owner, section.id, 'en', {
      html: '<p>Second save</p>',
      expectedUpdatedAt: stamp(first),
    });
    await expect(
      studio.saveContent(owner, section.id, 'en', {
        html: '<p>Stale</p>',
        expectedUpdatedAt: stamp(first),
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect((await fresh(book.id, section.id)).languages['en']?.working?.html).toBe(
      '<p>Second save</p>',
    );

    // scripts and unsafe markup never survive
    const unsafe = await studio.saveContent(owner, section.id, 'en', {
      html: '<p onclick="x()">Hi<script>alert(1)</script></p><img src="http://evil.test/a.png">',
      expectedUpdatedAt: stamp(again),
    });
    expect(unsafe.cleared).toBe(false);
    const stored = (await fresh(book.id, section.id)).languages['en']?.working?.html ?? '';
    expect(stored).not.toMatch(/script|onclick|evil/);
    expect(bn.revision?.status).toBe('DRAFT');

    // a draft is invisible to students
    expect(await study.listSections(book.id)).toEqual([]);
    await expect(study.getSection(section.id)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('clears a never-published language, and refuses to empty a published one', async () => {
    const book = await newBook('Empty and clear');
    const section = await studio.createSection(owner, book.id, { titleEn: 'Notes' });
    // nothing to save yet: no draft is created from empty text
    expect(
      await studio.saveContent(owner, section.id, 'en', {
        html: '<p></p>',
        expectedUpdatedAt: null,
      }),
    ).toEqual({ cleared: true, revision: null });
    expect((await fresh(book.id, section.id)).languages['en']?.working).toBeNull();
    // writing then deleting all the text removes the unpublished draft
    const saved = await studio.saveContent(owner, section.id, 'en', {
      html: '<p>Temporary</p>',
      expectedUpdatedAt: null,
    });
    expect(saved.cleared).toBe(false);
    expect(
      (await studio.saveContent(owner, section.id, 'en', { html: '', expectedUpdatedAt: null }))
        .cleared,
    ).toBe(true);
    expect((await fresh(book.id, section.id)).languages['en']?.working).toBeNull();

    // once published, it cannot be emptied
    await studio.saveContent(owner, section.id, 'en', {
      html: '<p>Live</p>',
      expectedUpdatedAt: null,
    });
    await studio.publish(owner, book.id);
    const draft = await studio.saveContent(owner, section.id, 'en', {
      html: '<p>Live, edited</p>',
      expectedUpdatedAt: null,
    });
    await expect(
      studio.saveContent(owner, section.id, 'en', {
        html: '',
        expectedUpdatedAt: stamp(draft),
      }),
    ).rejects.toBeInstanceOf(UnprocessableEntityException);
  });

  it('publishes to the existing student pages, updates without duplicates, and can unpublish', async () => {
    const book = await newBook('Publishing');
    const intro = await studio.createSection(owner, book.id, { titleEn: 'Introduction' });
    const themes = await studio.createSection(owner, book.id, { titleEn: 'Themes' });
    const empty = await studio.createSection(owner, book.id, { titleEn: 'Left empty' });
    // a legacy section of the same book, written the old way, must not be touched
    const legacy = await structure.createSection(owner, book.id, { titleEn: 'Legacy section' });
    const legacyItem = await prisma.studyItem.create({
      data: { sectionId: legacy.id, kind: 'SUMMARY', sequence: 1 },
    });
    await prisma.contentRevision.create({
      data: {
        itemId: legacyItem.id,
        language: 'en',
        versionNumber: 1,
        text: 'Old summary',
        status: 'PUBLISHED',
        origin: 'IMPORT',
        publishedAt: new Date(),
      },
    });
    await structure.setSectionStatus(owner, legacy.id, 'PUBLISHED');
    const legacyBefore = await prisma.bookSection.findUniqueOrThrow({ where: { id: legacy.id } });
    // the Studio lists only its own sections
    expect((await studio.book(owner, book.id)).sections.map((s) => s.id)).not.toContain(legacy.id);

    await expect(studio.publish(owner, book.id)).rejects.toBeInstanceOf(ConflictException); // nothing yet
    await studio.saveContent(owner, intro.id, 'en', {
      html: '<p>Intro in English</p>',
      expectedUpdatedAt: null,
    });
    await studio.saveContent(owner, themes.id, 'en', { html: formatted, expectedUpdatedAt: null });
    await studio.saveContent(owner, themes.id, 'bn', { html: bangla, expectedUpdatedAt: null });

    const result = await studio.publish(owner, book.id);
    expect(result).toEqual({ revisionsPublished: 3, sectionsShown: 2, sectionsEmpty: 1 });

    // students: only the written sections, in the saved order, both languages, formatting intact
    const shown = await study.listSections(book.id);
    expect(shown.map((s) => s.titleEn)).toEqual(['Introduction', 'Themes', 'Legacy section']);
    expect(shown.find((s) => s.id === themes.id)?.availableKinds).toEqual(['NOTES']);
    const page = await study.getSection(themes.id);
    const unit = page.items.find((item) => item.kind === 'NOTES');
    expect(unit?.htmlEn).toContain('<strong>Bold</strong>');
    expect(unit?.htmlEn).toContain('<table>');
    expect(unit?.htmlBn).toContain('সান্তিয়াগো');
    await expect(study.getSection(empty.id)).rejects.toBeInstanceOf(NotFoundException);
    expect(page.previousSectionId).toBe(intro.id);

    // existing material is unaffected
    const legacyAfter = await prisma.bookSection.findUniqueOrThrow({ where: { id: legacy.id } });
    expect(legacyAfter.publicationStatus).toBe('PUBLISHED');
    expect(legacyAfter.sequence).toBe(legacyBefore.sequence);
    expect((await study.getSection(legacy.id)).items[0]?.textEn).toBe('Old summary');

    // after publishing, the studio shows the live text as the working text: nothing left to publish
    await expect(studio.publish(owner, book.id)).rejects.toBeInstanceOf(ConflictException);

    // edit a published section: students keep the old text until the next publish, no duplicates
    const live = await fresh(book.id, intro.id);
    expect(live.languages['en']?.published?.html).toBe('<p>Intro in English</p>');
    await studio.saveContent(owner, intro.id, 'en', {
      html: '<p>Intro, revised</p>',
      expectedUpdatedAt: null,
    });
    expect((await study.getSection(intro.id)).items[0]?.htmlEn).toBe('<p>Intro in English</p>');
    expect(await studio.publish(owner, book.id)).toMatchObject({ revisionsPublished: 1 });
    expect((await study.getSection(intro.id)).items[0]?.htmlEn).toBe('<p>Intro, revised</p>');
    const units = await prisma.studyItem.count({ where: { sectionId: intro.id } });
    const livePerLanguage = await prisma.contentRevision.count({
      where: { item: { sectionId: intro.id }, language: 'en', status: 'PUBLISHED' },
    });
    expect([units, livePerLanguage]).toEqual([1, 1]);

    // unpublish hides the Studio sections only; publish shows them again
    expect(await studio.unpublish(owner, book.id)).toEqual({ sectionsHidden: 2 });
    expect((await study.listSections(book.id)).map((s) => s.titleEn)).toEqual(['Legacy section']);
    await studio.saveContent(owner, themes.id, 'en', {
      html: '<p>Changed</p>',
      expectedUpdatedAt: null,
    });
    expect(await studio.publish(owner, book.id)).toMatchObject({ sectionsShown: 2 });
    expect((await study.listSections(book.id)).map((s) => s.titleEn)).toEqual([
      'Introduction',
      'Themes',
      'Legacy section',
    ]);
  });

  it('refuses to publish into a book or course that students cannot see', async () => {
    const book = await newBook('Hidden book', 'DRAFT');
    const section = await studio.createSection(owner, book.id, { titleEn: 'A' });
    await studio.saveContent(owner, section.id, 'en', {
      html: '<p>Text</p>',
      expectedUpdatedAt: null,
    });
    await expect(studio.publish(owner, book.id)).rejects.toBeInstanceOf(ConflictException);
    // the draft text is still saved, nothing was published
    expect((await fresh(book.id, section.id)).languages['en']?.working?.status).toBe('DRAFT');
  });
});

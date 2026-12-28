// Writer Profiles against a real, migrated PostgreSQL. Skipped unless CMS_TEST_DATABASE_URL is set.
// Everything is created with a per-run id and removed afterwards. Clearly labelled TEST data only.
import { randomBytes, randomUUID } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AdminActor } from './admin/actor.js';
import { PrismaService } from './database/prisma.service.js';
import { AdminWritersService } from './writers/admin-writers.service.js';
import {
  parseExamQuestion,
  parseImage,
  parseReference,
  parseTimelineEvent,
  parseWork,
  parseWriter,
} from './writers/writer-fields.js';
import { WritersService } from './writers/writers.service.js';

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('writer profiles (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const admin = new AdminWritersService(prisma);
  const reader = new WritersService(prisma);
  const sql = (text: string, params: unknown[] = []) => raw.query(text, params);

  const owner: AdminActor = {
    id: `wr-${run}-owner`,
    email: 'o@x.test',
    displayName: null,
    role: 'OWNER',
  };
  const editor: AdminActor = { ...owner, id: `wr-${run}-editor`, role: 'EDITOR' };

  const writerIds: string[] = [];
  const imageIds: string[] = [];
  const bookIds: string[] = [];
  const slug = (name: string) => `test-${run}-${name}`;

  async function newWriter(name: string, extra: Record<string, unknown> = {}) {
    const made = await admin.create(
      owner,
      parseWriter(
        {
          name: `TEST ${name}`,
          slug: slug(name),
          nationality: 'TESTLAND',
          occupation: 'Test writer',
          intro: 'TEST introduction line.',
          periods: ['RENAISSANCE'],
          categories: ['POET'],
          ...extra,
        },
        true,
      ),
    );
    writerIds.push(made.id);
    return made;
  }

  async function storedImage() {
    const id = randomUUID();
    await sql(
      `INSERT INTO "StudyImage" ("id","mimeType","byteSize","data") VALUES ($1,'image/png',4,$2)`,
      [id, Buffer.from([0x89, 0x50, 0x4e, 0x47])],
    );
    imageIds.push(id);
    return id;
  }

  const intro = { html: '<p>TEST body</p>', text: 'TEST body' };

  beforeAll(async () => {
    await raw.connect();
    // Fixtures only. Replica mode (needs a superuser) skips foreign keys and the append-only
    // audit trigger for this session, so the test data can be removed again afterwards.
    await sql("SET session_replication_role = 'replica'");
    await sql(
      `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt") VALUES ($1,$1,$2,'OWNER'::"UserRole",now())`,
      [owner.id, owner.email],
    );
  });

  afterAll(async () => {
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = $1`, [owner.id]);
    // writers cascade to their pictures, works and notes
    for (const id of writerIds) {
      await sql(`DELETE FROM "Writer" WHERE "id" = $1`, [id]);
    }
    for (const id of imageIds) await sql(`DELETE FROM "StudyImage" WHERE "id" = $1`, [id]);
    await sql(`DELETE FROM "User" WHERE "id" = $1`, [owner.id]);
    for (const id of bookIds) {
      await sql(`DELETE FROM "Book" WHERE "id" = $1`, [id]);
      await sql(`DELETE FROM "Course" WHERE "id" = $1`, [`${id}-c`]);
    }
    await raw.end();
    await prisma.$disconnect();
  });

  it('only the Owner may write: an editor is refused by every service method too', async () => {
    const parsed = parseWriter(
      { name: 'TEST X', nationality: 'x', occupation: 'x', intro: 'x' },
      true,
    );
    await expect(admin.create(editor, parsed)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(admin.list(editor)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(admin.publish(editor, 'x')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(admin.remove(editor, 'x')).rejects.toBeInstanceOf(ForbiddenException);
    await expect(admin.saveSection(editor, 'x', 'introduction', intro)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('a draft is invisible to visitors; publishing needs the basics and an introduction', async () => {
    const { id } = await newWriter('draft');
    await expect(reader.detail(slug('draft'))).rejects.toThrow(/not found/i);
    expect((await reader.list({})).writers.map((w) => w.slug)).not.toContain(slug('draft'));

    await expect(admin.publish(owner, id)).rejects.toThrow(/Introduction/);
    await admin.saveSection(owner, id, 'introduction', intro);
    const published = await admin.publish(owner, id);
    expect(published.status).toBe('PUBLISHED');

    const profile = await reader.detail(slug('draft'));
    expect(profile.name).toBe('TEST draft');
    expect(profile.sections.map((s) => s.key)).toEqual(['introduction']);

    await admin.unpublish(owner, id);
    await expect(reader.detail(slug('draft'))).rejects.toThrow(/not found/i);
  });

  it('a writer without a period or category cannot be published', async () => {
    const { id } = await newWriter('empty', { periods: [], categories: [] });
    await admin.saveSection(owner, id, 'introduction', intro);
    await expect(admin.publish(owner, id)).rejects.toThrow(/period/);
    await admin.update(owner, id, parseWriter({ periods: ['ROMANTIC'] }, false));
    await expect(admin.publish(owner, id)).rejects.toThrow(/category/);
  });

  it('a published writer cannot lose its periods, and its web address is fixed', async () => {
    const { id } = await newWriter('fixed');
    await admin.saveSection(owner, id, 'introduction', intro);
    await admin.publish(owner, id);
    await expect(admin.update(owner, id, parseWriter({ periods: [] }, false))).rejects.toThrow(
      /Unpublish first/,
    );
    await expect(
      admin.update(owner, id, parseWriter({ slug: 'another-address' }, false)),
    ).rejects.toThrow(/cannot change/);
  });

  it('two writers cannot share a web address', async () => {
    await newWriter('same');
    await expect(newWriter('same')).rejects.toThrow(/already exists/);
  });

  it('a picture shows to visitors only with a complete record and a verified licence', async () => {
    const { id } = await newWriter('pictures');
    await admin.saveSection(owner, id, 'introduction', intro);
    await admin.publish(owner, id);

    const imageId = await storedImage();
    const { id: rowId } = await admin.addImage(
      owner,
      id,
      parseImage({ imageId, role: 'PORTRAIT', isPrimary: true, caption: 'TEST portrait' }, true),
    );
    // recorded but incomplete: hidden everywhere public
    expect((await reader.detail(slug('pictures'))).images).toEqual([]);
    expect(
      (await reader.list({})).writers.find((w) => w.slug === slug('pictures'))?.portrait,
    ).toBeNull();

    // the licence cannot be called verified while the record is incomplete
    await expect(
      admin.updateImage(owner, rowId, parseImage({ licenceVerified: true }, false)),
    ).rejects.toThrow(/cannot be marked verified/);

    await admin.updateImage(
      owner,
      rowId,
      parseImage(
        {
          altText: 'TEST alt',
          sourceName: 'TEST source',
          sourceUrl: 'https://example.test/file',
          creator: 'TEST creator',
          licence: 'TEST licence',
          licenceVerified: true,
        },
        false,
      ),
    );
    const shown = (await reader.detail(slug('pictures'))).images;
    expect(shown).toHaveLength(1);
    expect(shown[0]).toMatchObject({
      path: `/study-images/${imageId}`,
      caption: 'TEST portrait',
      licence: 'TEST licence',
    });
    expect(
      (await reader.list({})).writers.find((w) => w.slug === slug('pictures'))?.portrait?.path,
    ).toBe(`/study-images/${imageId}`);

    // the same picture cannot be attached twice to one writer
    await expect(
      admin.addImage(owner, id, parseImage({ imageId, role: 'PORTRAIT', caption: 'again' }, true)),
    ).rejects.toThrow(/already/);
    // a picture that was never uploaded is refused
    await expect(
      admin.addImage(
        owner,
        id,
        parseImage({ imageId: randomUUID(), role: 'PLACE', caption: 'x' }, true),
      ),
    ).rejects.toThrow(/not uploaded/);
  });

  it('only one main picture per writer, and only a portrait can be it', async () => {
    const { id } = await newWriter('primary');
    const first = await admin.addImage(
      owner,
      id,
      parseImage(
        { imageId: await storedImage(), role: 'PORTRAIT', isPrimary: true, caption: 'one' },
        true,
      ),
    );
    const second = await admin.addImage(
      owner,
      id,
      parseImage(
        { imageId: await storedImage(), role: 'PORTRAIT', isPrimary: true, caption: 'two' },
        true,
      ),
    );
    const rows = await sql(`SELECT "id","isPrimary" FROM "WriterImage" WHERE "writerId" = $1`, [
      id,
    ]);
    expect(
      rows.rows.filter((r: { isPrimary: boolean }) => r.isPrimary).map((r: { id: string }) => r.id),
    ).toEqual([second.id]);
    expect(first.id).not.toBe(second.id);
    expect(() => parseImage({ role: 'PLACE', isPrimary: true }, false)).toThrow(/portrait/);
    // an existing non-portrait cannot be made the main picture either (the role is not in the request)
    const place = await admin.addImage(
      owner,
      id,
      parseImage({ imageId: await storedImage(), role: 'PLACE', caption: 'a place' }, true),
    );
    await expect(
      admin.updateImage(owner, place.id, parseImage({ isPrimary: true }, false)),
    ).rejects.toThrow(/portrait/);
  });

  it('works: draft hidden, published shown by genre, library link only while public', async () => {
    const { id } = await newWriter('works');
    await admin.saveSection(owner, id, 'introduction', intro);
    await admin.publish(owner, id);

    const bookId = `wr-${run}-book`;
    bookIds.push(bookId);
    await sql(
      `INSERT INTO "Course" ("id","syllabusId","code","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,$1,'TEST course','PUBLISHED',now())`,
      [`${bookId}-c`, `wr-${run}-syl`],
    );
    await sql(
      `INSERT INTO "Book" ("id","courseId","titleEn","publicationStatus","updatedAt") VALUES ($1,$2,'TEST library book','PUBLISHED',now())`,
      [bookId, `${bookId}-c`],
    );

    const comedy = await admin.addWork(
      owner,
      id,
      parseWork({ title: 'TEST Comedy', genre: 'COMEDY', bookId, yearSort: 1600 }, true),
    );
    const tragedy = await admin.addWork(
      owner,
      id,
      parseWork({ title: 'TEST Tragedy', genre: 'TRAGEDY', certainty: 'APPROXIMATE' }, true),
    );
    await expect(
      admin.addWork(owner, id, parseWork({ title: 'TEST Comedy', genre: 'COMEDY' }, true)),
    ).rejects.toThrow(/already has a work/);
    await expect(
      admin.addWork(
        owner,
        id,
        parseWork({ title: 'TEST Odd', genre: 'COMEDY', bookId: 'nope' }, true),
      ),
    ).rejects.toThrow(/does not exist/);

    // drafts are not shown
    expect((await reader.detail(slug('works'))).works).toEqual([]);
    await expect(admin.setWorkStatus(owner, comedy.id, true)).rejects.toThrow(/Introduction/);
    await admin.saveWorkSection(owner, comedy.id, 'introduction', intro);
    const opened = await admin.getWork(owner, comedy.id);
    expect(opened.sections.map((row) => row.key)).toEqual(['introduction']);
    expect(opened.writerSlug).toBe(slug('works'));
    await admin.setWorkStatus(owner, comedy.id, true);
    await admin.saveWorkSection(owner, tragedy.id, 'introduction', intro);
    await admin.setWorkStatus(owner, tragedy.id, true);

    const works = (await reader.detail(slug('works'))).works;
    // tragedies come before comedies, as in the genre list
    expect(works.map((w) => w.title)).toEqual(['TEST Tragedy', 'TEST Comedy']);
    expect(works.find((w) => w.title === 'TEST Comedy')?.bookId).toBe(bookId);

    const page = await reader.work(slug('works'), comedy.slug);
    expect(page.sections.map((s) => s.key)).toEqual(['introduction']);
    expect(page.bookId).toBe(bookId);

    // the library page is withdrawn: the link disappears, the work stays
    await sql(`UPDATE "Book" SET "publicationStatus" = 'DRAFT' WHERE "id" = $1`, [bookId]);
    expect((await reader.work(slug('works'), comedy.slug)).bookId).toBeNull();

    // an unpublished writer takes its works with it
    await admin.unpublish(owner, id);
    await expect(reader.work(slug('works'), comedy.slug)).rejects.toThrow(/not found/i);
  });

  it('timeline, references and questions; a source-verified question needs its source note', async () => {
    const { id } = await newWriter('extras');
    await admin.saveSection(owner, id, 'introduction', intro);
    await admin.publish(owner, id);
    await admin.addTimelineEvent(
      owner,
      id,
      parseTimelineEvent({ yearLabel: '1616', sortYear: 1616, text: 'TEST death' }, true),
    );
    await admin.addTimelineEvent(
      owner,
      id,
      parseTimelineEvent(
        { yearLabel: 'c. 1590', sortYear: 1590, text: 'TEST early work', certainty: 'APPROXIMATE' },
        true,
      ),
    );
    await admin.addReference(
      owner,
      id,
      parseReference({ citation: 'TEST citation', url: 'https://example.test' }, true),
    );
    await admin.addExamQuestion(
      owner,
      id,
      parseExamQuestion({ type: 'SHORT', question: 'TEST practice?' }, true),
    );
    await expect(
      admin.addExamQuestion(
        owner,
        id,
        parseExamQuestion({ type: 'SHORT', question: 'TEST claimed', sourceVerified: true }, true),
      ),
    ).rejects.toThrow(/source note/);
    await admin.addExamQuestion(
      owner,
      id,
      parseExamQuestion(
        {
          type: 'ANALYTICAL',
          question: 'TEST verified',
          sourceVerified: true,
          sourceNote: 'TEST paper 2020',
        },
        true,
      ),
    );

    const profile = await reader.detail(slug('extras'));
    // earliest first; uncertain dates keep their label
    expect(profile.timeline.map((e) => [e.yearLabel, e.certainty])).toEqual([
      ['c. 1590', 'APPROXIMATE'],
      ['1616', 'ESTABLISHED'],
    ]);
    expect(profile.references).toHaveLength(1);
    const asked = Object.fromEntries(profile.examQuestions.map((q) => [q.question, q]));
    expect(asked['TEST practice?']).toMatchObject({ sourceVerified: false, sourceNote: null });
    expect(asked['TEST verified']).toMatchObject({
      sourceVerified: true,
      sourceNote: 'TEST paper 2020',
    });
  });

  it('the public list filters by name, period, category, nationality and letter', async () => {
    const a = await newWriter('alpha', {
      periods: ['ROMANTIC'],
      categories: ['POET'],
      nationality: 'TESTLAND-A',
    });
    const b = await newWriter('bravo', {
      periods: ['VICTORIAN'],
      categories: ['NOVELIST'],
      nationality: 'TESTLAND-B',
      featured: true,
    });
    for (const w of [a, b]) {
      await admin.saveSection(owner, w.id, 'introduction', intro);
      await admin.publish(owner, w.id);
    }
    const slugs = async (q: Parameters<WritersService['list']>[0]) =>
      (await reader.list(q)).writers
        .map((w) => w.slug)
        .filter((s) => s === slug('alpha') || s === slug('bravo'));
    expect(await slugs({ q: 'alph' })).toEqual([slug('alpha')]);
    expect(await slugs({ period: 'VICTORIAN' })).toEqual([slug('bravo')]);
    expect(await slugs({ category: 'POET' })).toEqual([slug('alpha')]);
    expect(await slugs({ nationality: 'testland-b' })).toEqual([slug('bravo')]);
    // filed by surname first: "alpha, TEST" is under A
    expect(await slugs({ letter: 'A' })).toEqual([slug('alpha')]);
    expect(await slugs({ letter: 'b' })).toEqual([slug('bravo')]);
    expect(await slugs({ featured: 'true' })).toEqual([slug('bravo')]);
    expect(await slugs({ recent: 'true' })).toHaveLength(2);
    // newest first
    expect(await slugs({ recent: 'true' })).toEqual([slug('bravo'), slug('alpha')]);
    await expect(reader.list({ period: 'STONE_AGE' })).rejects.toThrow(/period/);
    await expect(reader.list({ letter: 'AB' })).rejects.toThrow(/letter/);
    const facets = (await reader.list({})).facets;
    expect(facets.periods.map((f) => f.value)).toEqual(
      expect.arrayContaining(['ROMANTIC', 'VICTORIAN']),
    );
  });

  it('every change is written to the audit log; deleting a writer removes its pieces', async () => {
    const { id } = await newWriter('audit');
    await admin.saveSection(owner, id, 'introduction', intro);
    await admin.publish(owner, id);
    await admin.addWork(owner, id, parseWork({ title: 'TEST Poem', genre: 'POETRY' }, true));
    const events = await sql(
      `SELECT "action","actorId" FROM "ContentEvent" WHERE "entityType" = 'WRITER' AND "entityId" = $1 ORDER BY "createdAt"`,
      [id],
    );
    expect(events.rows.map((r: { action: string }) => r.action)).toEqual([
      'WRITER_CREATED',
      'WRITER_SECTION_SAVED',
      'WRITER_PUBLISHED',
      'WRITER_WORK_ADDED',
    ]);

    await admin.remove(owner, id);
    const left = await sql(`SELECT count(*)::int AS n FROM "WriterWork" WHERE "writerId" = $1`, [
      id,
    ]);
    expect(left.rows[0].n).toBe(0);
    await expect(admin.get(owner, id)).rejects.toThrow(/not found/i);
  });

  it('the owner sees what is still missing from a profile', async () => {
    const { id } = await newWriter('missing');
    await admin.saveSection(owner, id, 'introduction', intro);
    const detail = await admin.get(owner, id);
    expect(detail.missingSections).toHaveLength(14);
    expect(detail.missingSections).not.toContain('introduction');
  });
});

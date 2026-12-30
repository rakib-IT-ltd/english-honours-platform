// The content workflow and the editor scope rules, run against a real, migrated PostgreSQL.
// Skipped unless CMS_TEST_DATABASE_URL is set (CI sets it in the "database" job).
//
// Unlike cms-database.spec.ts these tests commit, because the services open their own
// transactions. Every row uses a per-run id and is removed again afterwards (the audit trail is
// append-only, so the clean-up switches triggers off for its own session; it needs a superuser).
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
import { AdminReadService } from './admin/admin-read.service.js';
import { parseQuestionType } from './admin/dto/parse.js';
import { RevisionsService } from './admin/revisions.service.js';
import { ScopeService } from './admin/scope.service.js';
import { PrismaService } from './database/prisma.service.js';
import { StudyService } from './study/study.service.js';

const url = process.env['CMS_TEST_DATABASE_URL'];

describe.skipIf(!url)('CMS workflow and editor scope (real database)', () => {
  const run = randomBytes(4).toString('hex');
  const id = (name: string) => `wf-${run}-${name}`;
  const raw = new pg.Client({ connectionString: url });
  const prisma = new PrismaService({ getOrThrow: () => url } as unknown as ConfigService);
  const scope = new ScopeService(prisma);
  const revisions = new RevisionsService(prisma, scope);
  const reads = new AdminReadService(prisma, scope);
  const study = new StudyService(prisma);

  const actor = (name: string, role: 'OWNER' | 'EDITOR'): AdminActor => ({
    id: id(name),
    email: `${id(name)}@example.test`,
    displayName: name,
    role,
  });
  const owner = actor('owner', 'OWNER');
  const ann = actor('ann', 'EDITOR'); // assigned to course A
  const bob = actor('bob', 'EDITOR'); // assigned to course A as well
  const cara = actor('cara', 'EDITOR'); // assigned to one book only
  const dan = actor('dan', 'EDITOR'); // grant revoked
  const eve = actor('eve', 'EDITOR'); // assigned to course B only

  const sectionA = id('section-a');
  const sectionA2 = id('section-a2'); // second book of course A
  const sectionB = id('section-b');
  const summaryA = id('summary-a');
  const quoteA = id('quote-a');
  const originalA = id('original-a');
  const summaryB = id('summary-b');
  const createdItems: string[] = [];

  async function sql(text: string, params: unknown[] = []) {
    return raw.query(text, params);
  }

  beforeAll(async () => {
    await raw.connect();
    // Fixtures only: parents that do not matter here (syllabus) are left out, so keys are not checked.
    await sql("SET session_replication_role = 'replica'");
    for (const actorRow of [owner, ann, bob, cara, dan, eve]) {
      await sql(
        `INSERT INTO "User" ("id","firebaseUid","email","role","updatedAt")
         VALUES ($1,$1,$2,$3::"UserRole",now())`,
        [actorRow.id, actorRow.email, actorRow.role],
      );
    }
    for (const course of ['a', 'b']) {
      await sql(
        `INSERT INTO "Course" ("id","syllabusId","code","titleEn","publicationStatus","updatedAt")
         VALUES ($1,$2,$1,'Test course','PUBLISHED',now())`,
        [id(`course-${course}`), id('syllabus')],
      );
    }
    for (const [book, course] of [
      ['a1', 'a'],
      ['a2', 'a'],
      ['b1', 'b'],
    ] as const) {
      await sql(
        `INSERT INTO "Book" ("id","courseId","titleEn","publicationStatus","updatedAt")
         VALUES ($1,$2,'Test book','PUBLISHED',now())`,
        [id(`book-${book}`), id(`course-${course}`)],
      );
    }
    for (const [section, book] of [
      [sectionA, 'a1'],
      [sectionA2, 'a2'],
      [sectionB, 'b1'],
    ] as const) {
      await sql(
        `INSERT INTO "BookSection" ("id","bookId","sequence","titleEn","publicationStatus","updatedAt")
         VALUES ($1,$2,1,'Test section','PUBLISHED',now())`,
        [section, id(`book-${book}`)],
      );
    }
    for (const [item, section, kind] of [
      [summaryA, sectionA, 'SUMMARY'],
      [quoteA, sectionA, 'QUOTATION'],
      [originalA, sectionA, 'ORIGINAL_TEXT'],
      [summaryB, sectionB, 'SUMMARY'],
    ] as const) {
      await sql(
        `INSERT INTO "StudyItem" ("id","sectionId","kind","sequence","textEn","updatedAt")
         VALUES ($1,$2,$3::"StudyResourceKind",1,'Legacy text',now())`,
        [item, section, kind],
      );
    }
    // Grants: course-wide, book-wide, revoked, and another course.
    const grants: Array<[AdminActor, string, string | null, boolean]> = [
      [ann, 'course-a', null, false],
      [bob, 'course-a', null, false],
      [cara, 'course-a', 'book-a1', false],
      [dan, 'course-a', null, true],
      [eve, 'course-b', null, false],
    ];
    for (const [who, course, book, revoked] of grants) {
      await sql(
        `INSERT INTO "StaffGrant" ("id","userId","email","role","revokedAt")
         VALUES ($1,$2,$3,'EDITOR',$4)`,
        [id(`grant-${who.displayName}`), who.id, who.email, revoked ? new Date() : null],
      );
      await sql(
        `INSERT INTO "StaffScope" ("id","grantId","courseId","bookId") VALUES ($1,$2,$3,$4)`,
        [
          id(`scope-${who.displayName}`),
          id(`grant-${who.displayName}`),
          id(course),
          book ? id(book) : null,
        ],
      );
    }
  });

  afterAll(async () => {
    const users = [owner, ann, bob, cara, dan, eve].map((a) => a.id);
    const items = [summaryA, quoteA, originalA, summaryB, ...createdItems];
    // The session is still in replica mode: no foreign keys, no append-only trigger.
    await sql(`DELETE FROM "ContentEvent" WHERE "actorId" = ANY($1)`, [users]);
    await sql(`DELETE FROM "ContentRevision" WHERE "itemId" = ANY($1)`, [items]);
    await sql(`DELETE FROM "StudyItem" WHERE "id" = ANY($1)`, [items]);
    await sql(`DELETE FROM "BookSection" WHERE "id" = ANY($1)`, [[sectionA, sectionA2, sectionB]]);
    await sql(`DELETE FROM "Book" WHERE "id" LIKE $1`, [`wf-${run}-book-%`]);
    await sql(`DELETE FROM "Course" WHERE "id" LIKE $1`, [`wf-${run}-course-%`]);
    await sql(`DELETE FROM "StaffScope" WHERE "id" LIKE $1`, [`wf-${run}-scope-%`]);
    await sql(`DELETE FROM "StaffGrant" WHERE "id" LIKE $1`, [`wf-${run}-grant-%`]);
    await sql(`DELETE FROM "User" WHERE "id" = ANY($1)`, [users]);
    await raw.end();
    await prisma.$disconnect();
  });

  /** What a student gets for one unit right now (only published text ever shows). */
  async function studentSees(item: string, section = sectionA) {
    const found = (await study.getSection(section)).items.find(
      (candidate) => candidate.id === item,
    );
    return found?.languages ?? null;
  }
  const status = async (revisionId: string) =>
    (await prisma.contentRevision.findUniqueOrThrow({ where: { id: revisionId } })).status;
  const eventsOf = async (revisionId: string) =>
    (
      await prisma.contentEvent.findMany({
        where: { entityType: 'REVISION', entityId: revisionId },
        orderBy: { createdAt: 'asc' },
      })
    ).map((event) => `${event.action}:${event.fromStatus ?? ''}>${event.toStatus ?? ''}`);

  // ---------- scope ----------

  describe('editor scope', () => {
    it('an editor reaches units of an assigned course, and the Owner reaches everything', async () => {
      await expect(reads.section(ann, sectionA)).resolves.toMatchObject({ id: sectionA });
      await expect(reads.section(ann, sectionA2)).resolves.toMatchObject({ id: sectionA2 });
      await expect(reads.section(owner, sectionB)).resolves.toMatchObject({ id: sectionB });
    });

    it('an editor of another course gets 404, exactly like a missing id', async () => {
      await expect(reads.section(ann, sectionB)).rejects.toBeInstanceOf(NotFoundException);
      await expect(reads.section(ann, id('does-not-exist'))).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(revisions.saveDraft(ann, summaryB, 'en', { text: 'x' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(
        revisions.createUnit(ann, sectionB, { kind: 'SUMMARY', language: 'en', text: 'x' }),
      ).rejects.toBeInstanceOf(NotFoundException);
      await expect(reads.history(ann, summaryB, 'en')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('a book-wide assignment covers that book only, not the rest of the course', async () => {
      await expect(reads.section(cara, sectionA)).resolves.toMatchObject({ id: sectionA });
      await expect(reads.section(cara, sectionA2)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('a revoked assignment stops working at once', async () => {
      await expect(reads.section(dan, sectionA)).rejects.toBeInstanceOf(NotFoundException);
      await expect(revisions.saveDraft(dan, summaryA, 'en', { text: 'x' })).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('an editor cannot reach a version or its history through its id either', async () => {
      const draft = await revisions.saveDraft(eve, summaryB, 'en', { text: 'Course B draft' });
      await expect(reads.revision(ann, draft.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(revisions.transition(ann, draft.id, 'submit')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await expect(reads.compare(ann, draft.id, 'published')).rejects.toBeInstanceOf(
        NotFoundException,
      );
      await revisions.transition(eve, draft.id, 'discard');
    });
  });

  // ---------- who may do what ----------

  describe('roles inside the service (defence in depth)', () => {
    it('an editor can never review, publish, withdraw, restore or archive', async () => {
      const draft = await revisions.saveDraft(ann, summaryA, 'bn', { text: 'ড্রাফট' });
      await revisions.transition(ann, draft.id, 'submit');
      for (const action of ['open', 'approve', 'reject', 'publish', 'withdraw'] as const) {
        await expect(
          revisions.transition(ann, draft.id, action, 'x'),
          action,
        ).rejects.toBeInstanceOf(ForbiddenException);
      }
      await expect(revisions.approveAndPublish(ann, draft.id)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(revisions.restore(ann, draft.id)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(revisions.setArchived(ann, summaryA, true)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(reads.queue(ann)).rejects.toBeInstanceOf(ForbiddenException);
      await expect(reads.dashboard(ann)).rejects.toBeInstanceOf(ForbiddenException);
      expect(await status(draft.id)).toBe('SUBMITTED'); // nothing moved
      await revisions.transition(ann, draft.id, 'reopen');
      await revisions.transition(ann, draft.id, 'discard');
    });

    it("an editor cannot submit, reopen or discard a colleague's draft", async () => {
      let draft = await revisions.saveDraft(ann, summaryA, 'bn', { text: 'অ্যানের ড্রাফট' });
      for (const action of ['submit', 'discard'] as const) {
        await expect(revisions.transition(bob, draft.id, action), action).rejects.toBeInstanceOf(
          ForbiddenException,
        );
      }
      await revisions.transition(ann, draft.id, 'submit');
      await expect(revisions.transition(bob, draft.id, 'reopen')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await revisions.transition(ann, draft.id, 'reopen');
      draft = await prisma.contentRevision.findUniqueOrThrow({ where: { id: draft.id } });
      // Bob edits it, which makes it his too; Ann stays an author, so she keeps access as well.
      const edited = await revisions.saveDraft(bob, summaryA, 'bn', {
        text: 'ববের সম্পাদনা',
        expectedUpdatedAt: draft.updatedAt.toISOString(),
      });
      expect(edited.lastEditedById).toBe(bob.id);
      await revisions.transition(bob, draft.id, 'discard');
    });
  });

  // ---------- the draft ----------

  describe('saving a draft', () => {
    it('creates a draft, needs the latest copy to update it, and refuses a stale one', async () => {
      const first = await revisions.saveDraft(ann, summaryA, 'en', { text: '  First draft  ' });
      expect(first).toMatchObject({
        status: 'DRAFT',
        versionNumber: 1,
        origin: 'HUMAN',
        text: 'First draft',
        authorId: ann.id,
      });
      // an update without the copy it started from is refused, so nothing is overwritten blindly
      await expect(revisions.saveDraft(ann, summaryA, 'en', { text: 'x' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      const second = await revisions.saveDraft(bob, summaryA, 'en', {
        text: 'Second draft',
        expectedUpdatedAt: first.updatedAt.toISOString(),
      });
      expect(second.id).toBe(first.id);
      // Ann still holds the old copy: her save must fail, not overwrite Bob's
      await expect(
        revisions.saveDraft(ann, summaryA, 'en', {
          text: 'Ann overwrites?',
          expectedUpdatedAt: first.updatedAt.toISOString(),
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(
        (await prisma.contentRevision.findUniqueOrThrow({ where: { id: first.id } })).text,
      ).toBe('Second draft');
      await revisions.transition(bob, first.id, 'discard');
    });

    it('stops editing once submitted, and after a rejection until it is reopened', async () => {
      const draft = await revisions.saveDraft(ann, summaryA, 'en', { text: 'Ready' });
      await revisions.transition(ann, draft.id, 'submit');
      const submitted = await prisma.contentRevision.findUniqueOrThrow({ where: { id: draft.id } });
      await expect(
        revisions.saveDraft(ann, summaryA, 'en', {
          text: 'Sneaky edit after submitting',
          expectedUpdatedAt: submitted.updatedAt.toISOString(),
        }),
      ).rejects.toBeInstanceOf(ConflictException);
      await revisions.transition(owner, draft.id, 'reject', 'Please add detail');
      await expect(
        revisions.saveDraft(ann, summaryA, 'en', { text: 'Edit while rejected' }),
      ).rejects.toBeInstanceOf(ConflictException);
      await revisions.transition(ann, draft.id, 'discard');
    });

    it('enforces what each kind of unit may hold in each language', async () => {
      await expect(
        revisions.saveDraft(ann, originalA, 'bn', { text: 'অনুবাদ' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException); // the original text is English only
      await expect(
        revisions.saveDraft(ann, summaryA, 'en', { text: 'x', note: 'summaries have no note' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      await expect(
        revisions.saveDraft(ann, summaryA, 'en', { text: '   ' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      // a Bangla quotation carries only the meaning, and cannot be submitted without it
      await expect(
        revisions.saveDraft(ann, quoteA, 'bn', { text: 'quote' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      const meaning = await revisions.saveDraft(ann, quoteA, 'bn', { note: 'অর্থ' });
      expect(meaning).toMatchObject({ text: null, note: 'অর্থ' });
      await revisions.transition(ann, meaning.id, 'submit');
      await revisions.transition(ann, meaning.id, 'reopen');
      await revisions.transition(ann, meaning.id, 'discard');
      // an English quotation needs the quotation itself before it can be submitted
      const noQuote = await revisions.saveDraft(ann, quoteA, 'en', { note: 'only a meaning' });
      await expect(revisions.transition(ann, noQuote.id, 'submit')).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
      await revisions.transition(ann, noQuote.id, 'discard');
    });

    it('adds a unit with its first draft, hidden from students until it is published', async () => {
      const created = await revisions.createUnit(ann, sectionA, {
        kind: 'CENTRAL_IDEA',
        language: 'en',
        text: 'A new idea',
      });
      createdItems.push(created.itemId);
      expect(created.revision).toMatchObject({ status: 'DRAFT', versionNumber: 1 });
      expect(await studentSees(created.itemId)).toBeNull();
      await revisions.transition(ann, created.revision.id, 'submit');
      await revisions.approveAndPublish(owner, created.revision.id);
      expect((await studentSees(created.itemId))?.en?.text).toBe('A new idea');
      // sequence numbers continue within the kind
      const second = await revisions.createUnit(ann, sectionA, {
        kind: 'CENTRAL_IDEA',
        language: 'bn',
        text: 'নতুন ধারণা',
      });
      createdItems.push(second.itemId);
      expect(second.sequence).toBe(created.sequence + 1);
    });

    it('keeps an example sentence on an English vocabulary entry, and nowhere else', async () => {
      await expect(
        revisions.saveDraft(ann, summaryA, 'en', { text: 'x', example: 'summaries have none' }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      const created = await revisions.createUnit(ann, sectionA, {
        kind: 'VOCABULARY',
        language: 'en',
        text: 'TEST-WORD',
        note: 'TEST explanation',
        example: '  A TEST sentence.  ',
      });
      createdItems.push(created.itemId);
      expect(created.revision).toMatchObject({
        note: 'TEST explanation',
        example: 'A TEST sentence.',
      });
      const edited = await revisions.saveDraft(ann, created.itemId, 'en', {
        text: 'TEST-WORD',
        note: 'TEST explanation',
        example: 'A second TEST sentence.',
        expectedUpdatedAt: created.revision.updatedAt.toISOString(),
      });
      expect(edited.example).toBe('A second TEST sentence.');
      await revisions.transition(ann, edited.id, 'submit');
      await revisions.approveAndPublish(owner, edited.id);
      expect((await studentSees(created.itemId))?.en?.example).toBe('A second TEST sentence.');
    });
  });

  // ---------- question types ----------

  describe('question types', () => {
    it('sorts questions into brief, short and broad; only the Owner can re-sort', async () => {
      const created = await revisions.createUnit(ann, sectionA, {
        kind: 'QUESTION_ANSWER',
        language: 'en',
        text: 'Test question?',
        note: 'Test answer',
        questionType: 'BRIEF',
      });
      createdItems.push(created.itemId);
      await revisions.transition(ann, created.revision.id, 'submit');
      await revisions.approveAndPublish(owner, created.revision.id);
      const shown = (await study.getSection(sectionA)).items.find((i) => i.id === created.itemId);
      expect(shown?.questionType).toBe('BRIEF');

      await expect(revisions.setQuestionType(ann, created.itemId, 'BROAD')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await revisions.setQuestionType(owner, created.itemId, 'BROAD');
      const moved = (await study.getSection(sectionA)).items.find((i) => i.id === created.itemId);
      expect(moved?.questionType).toBe('BROAD');
      await revisions.setQuestionType(owner, created.itemId, null);
      const cleared = (await study.getSection(sectionA)).items.find((i) => i.id === created.itemId);
      expect(cleared?.questionType).toBeNull();
      const changes = await prisma.contentEvent.count({
        where: { entityType: 'SECTION', entityId: sectionA, action: 'UNIT_TYPE_CHANGED' },
      });
      expect(changes).toBeGreaterThanOrEqual(2);
    });

    it('refuses a question type on anything that is not a question', async () => {
      await expect(
        revisions.createUnit(ann, sectionA, {
          kind: 'CENTRAL_IDEA',
          language: 'en',
          text: 'Test idea',
          questionType: 'SHORT',
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);
      const idea = await revisions.createUnit(ann, sectionA, {
        kind: 'CENTRAL_IDEA',
        language: 'en',
        text: 'Test idea',
      });
      createdItems.push(idea.itemId);
      await expect(revisions.setQuestionType(owner, idea.itemId, 'SHORT')).rejects.toBeInstanceOf(
        UnprocessableEntityException,
      );
    });

    it('reads only known types from a request', () => {
      expect(parseQuestionType(undefined)).toBeNull();
      expect(parseQuestionType('SHORT')).toBe('SHORT');
      expect(() => parseQuestionType('LONG')).toThrow();
      expect(() => parseQuestionType(3)).toThrow();
    });
  });

  // ---------- rich text ----------

  describe('formatted text', () => {
    it('is cleaned on the server, keeps a plain-text twin, and reaches students in both forms', async () => {
      const created = await revisions.createUnit(ann, sectionA, {
        kind: 'CENTRAL_IDEA',
        language: 'bn',
        html: '<p>বাংলা <strong>গুরুত্বপূর্ণ</strong></p><script>alert(1)</script><p onclick="x()">দ্বিতীয়</p>',
      });
      createdItems.push(created.itemId);
      expect(created.revision.html).toBe('<p>বাংলা <strong>গুরুত্বপূর্ণ</strong></p><p>দ্বিতীয়</p>');
      expect(created.revision.text).toBe('বাংলা গুরুত্বপূর্ণ\n\nদ্বিতীয়');

      // text and html are never both accepted, so they cannot disagree
      await expect(
        revisions.saveDraft(ann, created.itemId, 'bn', {
          text: 'plain',
          html: '<p>formatted</p>',
          expectedUpdatedAt: created.revision.updatedAt.toISOString(),
        }),
      ).rejects.toBeInstanceOf(BadRequestException);
      // formatting with no visible text counts as empty
      await expect(
        revisions.saveDraft(ann, created.itemId, 'bn', {
          html: '<p><br></p>',
          expectedUpdatedAt: created.revision.updatedAt.toISOString(),
        }),
      ).rejects.toBeInstanceOf(UnprocessableEntityException);

      // students see nothing until it is published, then both forms
      expect(await studentSees(created.itemId)).toBeNull();
      await revisions.transition(ann, created.revision.id, 'submit');
      await revisions.approveAndPublish(owner, created.revision.id);
      const item = (await study.getSection(sectionA)).items.find((i) => i.id === created.itemId)!;
      expect(item.textBn).toBe('বাংলা গুরুত্বপূর্ণ\n\nদ্বিতীয়');
      expect(item.htmlBn).toBe('<p>বাংলা <strong>গুরুত্বপূর্ণ</strong></p><p>দ্বিতীয়</p>');
      expect(item.htmlEn).toBeNull();
      expect(item.languages.bn?.html).toBe(item.htmlBn);

      // a plain-text edit later gives a plain version again (no stale formatting)
      const next = await revisions.saveDraft(ann, created.itemId, 'bn', { text: 'শুধু লেখা' });
      expect(next).toMatchObject({ text: 'শুধু লেখা', html: null });
      await revisions.transition(ann, next.id, 'discard');

      // restoring an older version brings its formatting back too
      const second = await revisions.saveDraft(ann, created.itemId, 'bn', {
        html: '<h2>নতুন</h2>',
      });
      await revisions.transition(ann, second.id, 'submit');
      await revisions.approveAndPublish(owner, second.id);
      const restored = await revisions.restore(owner, created.revision.id);
      expect(restored.html).toBe('<p>বাংলা <strong>গুরুত্বপূর্ণ</strong></p><p>দ্বিতীয়</p>');
    });

    it('serves clean HTML even if the database somehow holds unsafe HTML', async () => {
      const created = await revisions.createUnit(ann, sectionA, {
        kind: 'CENTRAL_IDEA',
        language: 'en',
        html: '<p>Safe</p>',
      });
      createdItems.push(created.itemId);
      await revisions.transition(ann, created.revision.id, 'submit');
      await revisions.approveAndPublish(owner, created.revision.id);
      await sql(`UPDATE "ContentRevision" SET "html" = $2 WHERE "id" = $1`, [
        created.revision.id,
        '<p onclick="x()">Hi</p><script>alert(1)</script>',
      ]);
      const item = (await study.getSection(sectionA)).items.find((i) => i.id === created.itemId)!;
      expect(item.htmlEn).toBe('<p>Hi</p>');
    });
  });

  // ---------- the approval workflow, end to end ----------

  describe('from draft to published, with what students see at every step', () => {
    it('edit, submit, reject, revise, resubmit, publish, replace, withdraw, restore', async () => {
      // Live material in both languages to start from.
      const liveEn = await revisions.saveDraft(ann, summaryA, 'en', { text: 'English v1' });
      await revisions.transition(ann, liveEn.id, 'submit');
      await revisions.approveAndPublish(owner, liveEn.id);
      const liveBn = await revisions.saveDraft(ann, summaryA, 'bn', { text: 'বাংলা ১' });
      await revisions.transition(ann, liveBn.id, 'submit');
      await revisions.approveAndPublish(owner, liveBn.id);
      expect(await studentSees(summaryA)).toMatchObject({
        en: { text: 'English v1', version: liveEn.versionNumber },
        bn: { text: 'বাংলা ১', version: liveBn.versionNumber },
      });

      // An editor starts a new English version: students still see v1.
      const v2 = await revisions.saveDraft(ann, summaryA, 'en', { text: 'English v2 (first try)' });
      expect(v2).toMatchObject({
        versionNumber: liveEn.versionNumber + 1,
        status: 'DRAFT',
        basedOnRevisionId: liveEn.id,
      });
      expect((await studentSees(summaryA))?.en?.text).toBe('English v1');

      // Submit, the Owner opens it, compares it with the live one and rejects it.
      await revisions.transition(ann, v2.id, 'submit');
      expect((await studentSees(summaryA))?.en?.text).toBe('English v1');
      await revisions.transition(owner, v2.id, 'open');
      const compared = await reads.compare(owner, v2.id, 'published');
      expect(compared.from.text).toBe('English v2 (first try)');
      expect(compared.to?.text).toBe('English v1');
      await expect(revisions.transition(owner, v2.id, 'reject')).rejects.toBeInstanceOf(
        BadRequestException,
      ); // a reason is required
      const rejected = await revisions.transition(owner, v2.id, 'reject', 'Please add the date');
      expect(rejected).toMatchObject({ status: 'REJECTED', reviewComment: 'Please add the date' });
      expect((await studentSees(summaryA))?.en?.text).toBe('English v1');

      // Rejecting English does not touch the Bangla that is live (independent languages).
      expect((await studentSees(summaryA))?.bn?.text).toBe('বাংলা ১');

      // The editor sees the feedback, reopens, revises and resubmits.
      const reopened = await revisions.transition(ann, v2.id, 'reopen');
      expect(reopened).toMatchObject({ status: 'DRAFT', reviewComment: 'Please add the date' });
      const revised = await revisions.saveDraft(ann, summaryA, 'en', {
        text: 'English v2 (with the date)',
        expectedUpdatedAt: reopened.updatedAt.toISOString(),
      });
      await revisions.transition(ann, revised.id, 'submit');

      // Approve only: still not live. Then publish: live, and v1 is superseded.
      const approved = await revisions.transition(owner, v2.id, 'approve', 'Good');
      expect(approved).toMatchObject({
        status: 'APPROVED',
        reviewerName: 'owner',
        reviewedById: owner.id,
      });
      expect((await studentSees(summaryA))?.en?.text).toBe('English v1');
      const before = (await prisma.bookSection.findUniqueOrThrow({ where: { id: sectionA } }))
        .contentUpdatedAt;
      const published = await revisions.transition(owner, v2.id, 'publish');
      expect(published.status).toBe('PUBLISHED');
      expect(published.publishedAt).not.toBeNull();
      expect(await status(liveEn.id)).toBe('SUPERSEDED');
      expect((await studentSees(summaryA))?.en).toMatchObject({
        text: 'English v2 (with the date)',
        version: liveEn.versionNumber + 1,
      });
      const after = (await prisma.bookSection.findUniqueOrThrow({ where: { id: sectionA } }))
        .contentUpdatedAt;
      expect(after.getTime()).toBeGreaterThan(before.getTime()); // devices are told to refresh

      // Exactly one live version per language, always.
      const live = await prisma.contentRevision.count({
        where: { itemId: summaryA, language: 'en', status: 'PUBLISHED' },
      });
      expect(live).toBe(1);

      // The audit trail tells the whole story of v2, in order.
      expect(await eventsOf(v2.id)).toEqual([
        'CREATED:>DRAFT',
        'SUBMITTED:DRAFT>SUBMITTED',
        'REVIEW_STARTED:SUBMITTED>IN_REVIEW',
        'REJECTED:IN_REVIEW>REJECTED',
        'REOPENED:REJECTED>DRAFT',
        'SUBMITTED:DRAFT>SUBMITTED',
        'APPROVED:SUBMITTED>APPROVED',
        'PUBLISHED:APPROVED>PUBLISHED',
      ]);
      expect(await eventsOf(liveEn.id)).toContain('SUPERSEDED:PUBLISHED>SUPERSEDED');

      // Withdraw: the English goes offline, the Bangla stays.
      await revisions.transition(owner, v2.id, 'withdraw', 'Under review');
      expect((await studentSees(summaryA))?.en).toBeNull();
      expect((await studentSees(summaryA))?.bn?.text).toBe('বাংলা ১');

      // Restore the first English version: a NEW version with the old text, published at once.
      const restored = await revisions.restore(owner, liveEn.id);
      expect(restored).toMatchObject({
        status: 'PUBLISHED',
        versionNumber: liveEn.versionNumber + 2,
        text: 'English v1',
        basedOnRevisionId: liveEn.id,
      });
      expect((await studentSees(summaryA))?.en).toMatchObject({
        text: 'English v1',
        version: liveEn.versionNumber + 2,
      });
      // history is intact: nothing was rewritten
      const n = liveEn.versionNumber;
      expect(
        (await reads.history(owner, summaryA, 'en'))
          .slice(0, 3)
          .map((r) => `${r.versionNumber}:${r.status}`),
      ).toEqual([`${n + 2}:PUBLISHED`, `${n + 1}:WITHDRAWN`, `${n}:SUPERSEDED`]);
      // a live version cannot be "restored" over itself
      await expect(revisions.restore(owner, restored.id)).rejects.toBeInstanceOf(ConflictException);
    });

    it('refuses to restore while a working copy is open, and never restores a discarded draft', async () => {
      const history = await reads.history(owner, summaryA, 'en');
      const old = history.find((r) => r.status === 'SUPERSEDED')!;
      const draft = await revisions.saveDraft(ann, summaryA, 'en', { text: 'Working copy' });
      await expect(revisions.restore(owner, old.id)).rejects.toBeInstanceOf(ConflictException);
      await revisions.transition(ann, draft.id, 'discard');
      // a discarded draft was never live, so it cannot be brought back
      await expect(revisions.restore(owner, draft.id)).rejects.toBeInstanceOf(ConflictException);
    });

    it('refuses every action from a status that does not allow it', async () => {
      const draft = await revisions.saveDraft(ann, summaryA, 'en', { text: 'Out of order' });
      for (const action of ['open', 'approve', 'reject', 'publish', 'withdraw'] as const) {
        await expect(
          revisions.transition(owner, draft.id, action, 'x'),
          action,
        ).rejects.toBeInstanceOf(ConflictException);
      }
      await expect(revisions.approveAndPublish(owner, draft.id)).rejects.toBeInstanceOf(
        ConflictException,
      );
      await revisions.transition(ann, draft.id, 'submit');
      await expect(revisions.transition(ann, draft.id, 'submit')).rejects.toBeInstanceOf(
        ConflictException,
      );
      await expect(revisions.transition(owner, draft.id, 'publish')).rejects.toBeInstanceOf(
        ConflictException,
      );
      await revisions.transition(ann, draft.id, 'discard').catch(() => undefined);
      await revisions.transition(ann, draft.id, 'reopen');
      await revisions.transition(ann, draft.id, 'discard');
    });

    it('two people acting at once cannot both win', async () => {
      const draft = await revisions.saveDraft(ann, summaryA, 'en', { text: 'Race' });
      await revisions.transition(ann, draft.id, 'submit');
      const results = await Promise.allSettled([
        revisions.approveAndPublish(owner, draft.id),
        revisions.approveAndPublish(owner, draft.id),
        revisions.transition(owner, draft.id, 'reject', 'No'),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const live = await prisma.contentRevision.count({
        where: { itemId: summaryA, language: 'en', status: 'PUBLISHED' },
      });
      expect(live).toBe(1);
    });

    it('archiving hides a unit from students and brings it back, with an audit entry', async () => {
      const [unit] = createdItems;
      expect((await studentSees(unit!))?.en?.text).toBe('A new idea');
      await revisions.setArchived(owner, unit!, true, 'Duplicate');
      expect(await studentSees(unit!)).toBeNull();
      await expect(revisions.setArchived(owner, unit!, true)).rejects.toBeInstanceOf(
        ConflictException,
      );
      // editors no longer see it in the section; the Owner does, to bring it back
      expect((await reads.section(ann, sectionA)).units.some((u) => u.id === unit)).toBe(false);
      expect((await reads.section(owner, sectionA)).units.some((u) => u.id === unit)).toBe(true);
      await expect(revisions.saveDraft(owner, unit!, 'en', { text: 'x' })).rejects.toBeInstanceOf(
        ConflictException,
      );
      await revisions.setArchived(owner, unit!, false);
      expect((await studentSees(unit!))?.en?.text).toBe('A new idea');
      const trail = await prisma.contentEvent.findMany({
        where: { entityType: 'SECTION', entityId: sectionA },
        orderBy: { createdAt: 'asc' },
      });
      expect(
        trail.map((event) => event.action).filter((action) => action !== 'UNIT_TYPE_CHANGED'),
      ).toEqual(['UNIT_ARCHIVED', 'UNIT_UNARCHIVED']);
    });
  });

  describe('reading for the admin screens', () => {
    it('the start screen lists only what the person may work on', async () => {
      const mine = (who: AdminActor) =>
        reads.workspace(who).then((w) =>
          w.courses
            .filter((course) => course.id.startsWith(`wf-${run}-`))
            .flatMap((course) =>
              (course.books as { id: string; sections: { id: string }[] }[]).map((book) => book.id),
            )
            .sort(),
        );
      expect(await mine(owner)).toEqual([id('book-a1'), id('book-a2'), id('book-b1')].sort());
      expect(await mine(ann)).toEqual([id('book-a1'), id('book-a2')].sort()); // whole course A
      expect(await mine(cara)).toEqual([id('book-a1')]); // one book only
      expect(await mine(eve)).toEqual([id('book-b1')]);
      expect(await mine(dan)).toEqual([]); // revoked
    });

    it('shows, per language, the live version and the working copy', async () => {
      const draft = await revisions.saveDraft(ann, summaryA, 'bn', { text: 'বাংলা ২ (খসড়া)' });
      const section = await reads.section(ann, sectionA);
      const unit = section.units.find((u) => u.id === summaryA)!;
      expect(unit.languages['en']).toMatchObject({
        published: { status: 'PUBLISHED' },
        working: null,
      });
      expect(unit.languages['bn']).toMatchObject({
        published: { status: 'PUBLISHED' },
        working: { id: draft.id, status: 'DRAFT' },
      });
      await revisions.transition(ann, draft.id, 'discard');
    });

    it('lists what waits for the Owner, oldest first, and counts everything on the dashboard', async () => {
      const draft = await revisions.saveDraft(ann, summaryA, 'bn', { text: 'অপেক্ষমাণ' });
      await revisions.transition(ann, draft.id, 'submit');
      const queue = await reads.queue(owner);
      expect(queue.some((entry) => entry.id === draft.id)).toBe(true);
      expect(queue.find((entry) => entry.id === draft.id)).toMatchObject({
        authorName: ann.email,
        kind: 'SUMMARY',
        language: 'bn',
      });
      const dashboard = await reads.dashboard(owner);
      expect(dashboard.revisions['SUBMITTED']).toBeGreaterThanOrEqual(1);
      expect(dashboard.recentActivity.length).toBeGreaterThan(0);
      await revisions.transition(owner, draft.id, 'reject', 'Not now');
      await revisions.transition(ann, draft.id, 'discard');
    });
  });
});

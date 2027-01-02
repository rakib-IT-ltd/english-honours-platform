import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { richContent, sanitiseHtml } from '../common/rich-text.js';
import { PrismaService } from '../database/prisma.service.js';
import { assertOwner, type AdminActor } from './actor.js';
import { LANGUAGES, OPEN_STATUSES, type Language } from './revision-rules.js';
import { RevisionsService } from './revisions.service.js';
import { StructureService, checkSectionPatch, type SectionFields } from './structure.service.js';

/** Parks sections while their numbers are reassigned (numbers are unique per book). */
const TEMPORARY_SEQUENCE = 1_000_000_000;

/** The one kind of unit a Studio section holds. */
const STUDIO_KIND = 'NOTES' as const;

export interface RevisionView {
  id: string;
  status: string;
  versionNumber: number;
  html: string | null;
  text: string | null;
  updatedAt: Date;
  publishedAt: Date | null;
}

/** What the editor of one language needs: the copy being worked on and the one students see. */
export interface LanguageView {
  working: RevisionView | null;
  published: RevisionView | null;
}

const REVISION_SELECT = {
  id: true,
  language: true,
  status: true,
  versionNumber: true,
  html: true,
  text: true,
  updatedAt: true,
  publishedAt: true,
} as const;

function view(row: {
  id: string;
  status: string;
  versionNumber: number;
  html: string | null;
  text: string | null;
  updatedAt: Date;
  publishedAt: Date | null;
}): RevisionView {
  return {
    id: row.id,
    status: row.status,
    versionNumber: row.versionNumber,
    // cleaned again on the way out, as everywhere: nothing unsafe is ever served
    html: row.html ? sanitiseHtml(row.html) : null,
    text: row.text,
    updatedAt: row.updatedAt,
    publishedAt: row.publishedAt,
  };
}

/** True when formatted text has no visible words (a section needs some text to be saved). */
export function isBlankHtml(html: string | null | undefined): boolean {
  if (html === null || html === undefined) return true;
  return richContent(html).text === null;
}

/**
 * The Content Studio: a book's notes as one list of sections the Owner names, orders, writes and
 * publishes on one page. It sits on the existing tables: each Studio section is a BookSection with
 * one NOTES unit (English and Bangla versions), and saving and publishing go through the same
 * revision workflow, audit trail and student endpoints as every other study material. Owner only.
 */
@Injectable()
export class StudioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly structure: StructureService,
    private readonly revisions: RevisionsService,
  ) {}

  /** A Studio section: a reading section (not the question bank) with a NOTES unit. */
  private async requireStudioSection(sectionId: string) {
    const section = await this.prisma.bookSection.findUnique({
      where: { id: sectionId },
      select: {
        id: true,
        bookId: true,
        titleEn: true,
        isQuestionBank: true,
        items: {
          where: { kind: STUDIO_KIND, archivedAt: null },
          orderBy: { sequence: 'asc' },
          take: 1,
          select: { id: true },
        },
      },
    });
    const item = section?.items[0];
    if (!section || section.isQuestionBank || !item) {
      throw new NotFoundException('Studio section not found');
    }
    return { id: section.id, bookId: section.bookId, titleEn: section.titleEn, itemId: item.id };
  }

  /**
   * Every syllabus with its subjects (courses) and their books, for the Studio's selectors: level
   * (Honours or Masters), university, year, subject, book. Read only; nothing here is created.
   */
  async catalog(actor: AdminActor) {
    assertOwner(actor, 'The Content Studio');
    const syllabuses = await this.prisma.syllabus.findMany({
      select: {
        id: true,
        versionLabel: true,
        isCurrent: true,
        university: { select: { id: true, nameEn: true } },
        academicProgram: { select: { id: true, nameEn: true, programmeType: true } },
        programLevel: {
          select: {
            level: { select: { id: true, code: true, sequence: true, nameEn: true, nameBn: true } },
          },
        },
        academicSession: { select: { id: true, label: true } },
        courses: {
          orderBy: [{ sequence: 'asc' }, { code: 'asc' }],
          select: {
            id: true,
            code: true,
            titleEn: true,
            publicationStatus: true,
            books: {
              orderBy: [{ sequence: 'asc' }, { titleEn: 'asc' }],
              select: { id: true, titleEn: true, publicationStatus: true },
            },
          },
        },
      },
    });
    return {
      syllabuses: syllabuses
        .map(({ academicProgram, programLevel, academicSession, ...syllabus }) => ({
          ...syllabus,
          level: academicProgram.programmeType,
          program: { id: academicProgram.id, nameEn: academicProgram.nameEn },
          year: programLevel.level,
          session: academicSession,
        }))
        .sort(
          (a, b) =>
            a.university.nameEn.localeCompare(b.university.nameEn) ||
            a.year.sequence - b.year.sequence ||
            Number(b.isCurrent) - Number(a.isCurrent),
        ),
    };
  }

  /** Everything the Studio page shows for one book, in one request. */
  async book(actor: AdminActor, bookId: string) {
    assertOwner(actor, 'The Content Studio');
    const book = await this.prisma.book.findUnique({
      where: { id: bookId },
      select: {
        id: true,
        titleEn: true,
        titleBn: true,
        publicationStatus: true,
        updatedAt: true,
        course: {
          select: {
            id: true,
            code: true,
            titleEn: true,
            syllabusId: true,
            publicationStatus: true,
          },
        },
        sections: {
          where: {
            isQuestionBank: false,
            items: { some: { kind: STUDIO_KIND, archivedAt: null } },
          },
          orderBy: { sequence: 'asc' },
          select: {
            id: true,
            sequence: true,
            titleEn: true,
            titleBn: true,
            publicationStatus: true,
            updatedAt: true,
            items: {
              where: { kind: STUDIO_KIND, archivedAt: null },
              orderBy: { sequence: 'asc' },
              take: 1,
              select: {
                id: true,
                revisions: {
                  where: { status: { in: ['PUBLISHED', ...OPEN_STATUSES] } },
                  select: REVISION_SELECT,
                },
              },
            },
          },
        },
      },
    });
    if (!book) throw new NotFoundException('Book not found');
    const { sections, ...rest } = book;
    return {
      ...rest,
      sections: sections.map((section) => {
        const item = section.items[0];
        const revisions = item?.revisions ?? [];
        const languages = Object.fromEntries(
          LANGUAGES.map((language) => {
            const published = revisions.find(
              (r) => r.language === language && r.status === 'PUBLISHED',
            );
            const working = revisions.find(
              (r) => r.language === language && r.status !== 'PUBLISHED',
            );
            const state: LanguageView = {
              working: working ? view(working) : null,
              published: published ? view(published) : null,
            };
            return [language, state];
          }),
        );
        return {
          id: section.id,
          sequence: section.sequence,
          titleEn: section.titleEn,
          titleBn: section.titleBn,
          publicationStatus: section.publicationStatus,
          updatedAt: section.updatedAt,
          itemId: item?.id ?? null,
          languages,
        };
      }),
    };
  }

  /** Adds a section and its (empty) notes unit in one step; it stays hidden until published. */
  async createSection(actor: AdminActor, bookId: string, input: Partial<SectionFields>) {
    assertOwner(actor, 'Adding a Studio section');
    const fields = checkSectionPatch({ titleEn: input.titleEn, titleBn: input.titleBn });
    if (!fields.titleEn) throw new UnprocessableEntityException('The English title is required');
    return this.prisma.$transaction(async (tx) => {
      const section = await this.structure.createSectionIn(tx, actor.id, bookId, fields);
      const item = await tx.studyItem.create({
        data: { sectionId: section.id, kind: STUDIO_KIND, sequence: 1 },
      });
      return { ...section, itemId: item.id };
    });
  }

  async renameSection(
    actor: AdminActor,
    sectionId: string,
    patch: Partial<SectionFields>,
    expectedUpdatedAt: string,
  ) {
    assertOwner(actor, 'Renaming a Studio section');
    await this.requireStudioSection(sectionId);
    return this.structure.updateSection(
      actor,
      sectionId,
      { titleEn: patch.titleEn, titleBn: patch.titleBn },
      expectedUpdatedAt,
    );
  }

  /** Puts the book's Studio sections in the given order (all of them, each once). */
  async reorder(actor: AdminActor, bookId: string, orderedIds: string[]) {
    assertOwner(actor, 'Reordering Studio sections');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.bookSection.findMany({
        where: {
          bookId,
          isQuestionBank: false,
          items: { some: { kind: STUDIO_KIND, archivedAt: null } },
        },
        orderBy: { sequence: 'asc' },
        select: { id: true, sequence: true },
      });
      const same =
        new Set(orderedIds).size === orderedIds.length &&
        orderedIds.length === current.length &&
        current.every((section) => orderedIds.includes(section.id));
      if (!same) {
        throw new ConflictException(
          'The list of sections changed meanwhile. Reload the page and try again.',
        );
      }
      // The sections take over the same set of numbers, so nothing else in the book moves.
      const numbers = current.map((section) => section.sequence);
      for (const [index, id] of orderedIds.entries()) {
        await tx.bookSection.update({
          where: { id },
          data: { sequence: TEMPORARY_SEQUENCE + index },
        });
      }
      const now = new Date();
      for (const [index, id] of orderedIds.entries()) {
        await tx.bookSection.update({
          where: { id },
          data: { sequence: numbers[index] as number, contentUpdatedAt: now },
        });
      }
      await tx.contentEvent.create({
        data: {
          entityType: 'BOOK',
          entityId: bookId,
          action: 'SECTIONS_REORDERED',
          actorId: actor.id,
          comment: `${orderedIds.length} sections`,
        },
      });
      const sections = await tx.bookSection.findMany({
        where: { id: { in: orderedIds } },
        orderBy: { sequence: 'asc' },
        select: { id: true, sequence: true, updatedAt: true },
      });
      return { sections };
    });
  }

  /**
   * Deletes a Studio section for good, with its text in both languages. This also removes what
   * students saved on the section (notes, bookmarks, reading progress). The audit trail keeps a
   * record. The caller must say `confirm: true`.
   */
  async deleteSection(actor: AdminActor, sectionId: string, confirm: boolean) {
    assertOwner(actor, 'Deleting a Studio section');
    if (!confirm) throw new BadRequestException('Confirm the deletion');
    const section = await this.requireStudioSection(sectionId);
    await this.prisma.$transaction(async (tx) => {
      await tx.bookSection.delete({ where: { id: section.id } });
      // the "previous/next section" links of the others change, so devices refresh them all
      await tx.bookSection.updateMany({
        where: { bookId: section.bookId },
        data: { contentUpdatedAt: new Date() },
      });
      await tx.contentEvent.create({
        data: {
          entityType: 'SECTION',
          entityId: section.id,
          action: 'SECTION_DELETED',
          actorId: actor.id,
          comment: section.titleEn,
        },
      });
    });
    return { id: section.id };
  }

  /**
   * Saves one language of one section as a draft (this is what auto-save calls). Empty text is not
   * saved as a draft: a language that was never published is simply cleared, and a published one
   * cannot be emptied (unpublish or delete the section instead).
   */
  async saveContent(
    actor: AdminActor,
    sectionId: string,
    language: Language,
    input: { html: string; expectedUpdatedAt: string | null },
  ) {
    assertOwner(actor, 'Saving Studio content');
    const section = await this.requireStudioSection(sectionId);
    if (isBlankHtml(input.html)) {
      const [open, published] = await Promise.all([
        this.prisma.contentRevision.findFirst({
          where: { itemId: section.itemId, language, status: { in: [...OPEN_STATUSES] } },
          select: { id: true, status: true },
        }),
        this.prisma.contentRevision.findFirst({
          where: { itemId: section.itemId, language, status: 'PUBLISHED' },
          select: { id: true },
        }),
      ]);
      if (!open) return { cleared: true, revision: null };
      if (published) {
        throw new UnprocessableEntityException(
          'A published section cannot be emptied. Unpublish or delete the section instead.',
        );
      }
      if (open.status !== 'DRAFT') {
        throw new ConflictException('This version cannot be edited right now. Reload.');
      }
      await this.revisions.transition(actor, open.id, 'discard');
      return { cleared: true, revision: null };
    }
    const saved = await this.revisions.saveDraft(actor, section.itemId, language, {
      html: input.html,
      expectedUpdatedAt: input.expectedUpdatedAt,
    });
    return {
      cleared: false,
      revision: { id: saved.id, status: saved.status, updatedAt: saved.updatedAt },
    };
  }

  /**
   * Publishes the whole resource: every section's saved changes go live, in both languages, through
   * the normal revision workflow (so each keeps its history and a reviewer), and each section with
   * something to show becomes visible. Empty sections stay hidden. Safe to run again after a failure.
   */
  async publish(actor: AdminActor, bookId: string) {
    assertOwner(actor, 'Publishing the Studio content');
    const book = await this.prisma.book.findUnique({
      where: { id: bookId },
      select: {
        id: true,
        titleEn: true,
        publicationStatus: true,
        course: { select: { titleEn: true, publicationStatus: true } },
      },
    });
    if (!book) throw new NotFoundException('Book not found');
    if (book.course.publicationStatus !== 'PUBLISHED') {
      throw new ConflictException(
        `The course "${book.course.titleEn}" is not published, so students could not see this book yet.`,
      );
    }
    if (book.publicationStatus !== 'PUBLISHED') {
      throw new ConflictException(
        `The book "${book.titleEn}" is not published, so students could not see its sections yet.`,
      );
    }

    const sections = await this.prisma.bookSection.findMany({
      where: {
        bookId,
        isQuestionBank: false,
        items: { some: { kind: STUDIO_KIND, archivedAt: null } },
      },
      orderBy: { sequence: 'asc' },
      select: {
        id: true,
        publicationStatus: true,
        items: {
          where: { kind: STUDIO_KIND, archivedAt: null },
          take: 1,
          select: {
            id: true,
            revisions: {
              where: { status: { in: ['PUBLISHED', ...OPEN_STATUSES] } },
              select: { id: true, status: true, language: true },
            },
          },
        },
      },
    });

    let revisionsPublished = 0;
    let sectionsShown = 0;
    let newlyShown = 0;
    let sectionsEmpty = 0;
    for (const section of sections) {
      const revisions = section.items[0]?.revisions ?? [];
      for (const revision of revisions.filter((r) => r.status !== 'PUBLISHED')) {
        if (revision.status === 'REJECTED') {
          await this.revisions.transition(actor, revision.id, 'reopen');
        }
        if (revision.status === 'DRAFT' || revision.status === 'REJECTED') {
          await this.revisions.transition(actor, revision.id, 'submit');
        }
        if (revision.status === 'APPROVED') {
          await this.revisions.transition(actor, revision.id, 'publish');
        } else {
          await this.revisions.approveAndPublish(actor, revision.id);
        }
        revisionsPublished += 1;
      }
      const hasContent = revisions.length > 0;
      if (!hasContent) {
        sectionsEmpty += 1;
        continue;
      }
      if (section.publicationStatus !== 'PUBLISHED') {
        await this.structure.setSectionStatus(actor, section.id, 'PUBLISHED');
        newlyShown += 1;
      }
      sectionsShown += 1;
    }
    if (revisionsPublished === 0 && newlyShown === 0) {
      throw new ConflictException(
        sectionsShown === 0
          ? 'There is nothing to publish yet. Write some content first.'
          : 'Everything is already published. Change something first.',
      );
    }
    return { revisionsPublished, sectionsShown, sectionsEmpty };
  }

  /** Hides every Studio section of the book from students. Nothing is erased; publish shows it again. */
  async unpublish(actor: AdminActor, bookId: string) {
    assertOwner(actor, 'Unpublishing the Studio content');
    const sections = await this.prisma.bookSection.findMany({
      where: {
        bookId,
        isQuestionBank: false,
        publicationStatus: 'PUBLISHED',
        items: { some: { kind: STUDIO_KIND, archivedAt: null } },
      },
      select: { id: true },
    });
    for (const section of sections) {
      await this.structure.setSectionStatus(actor, section.id, 'DRAFT');
    }
    return { sectionsHidden: sections.length };
  }
}

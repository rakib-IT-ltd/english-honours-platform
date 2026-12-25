import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { STUDY_KINDS } from '../study/study-kinds.js';
import { assertOwner, type AdminActor } from './actor.js';
import {
  LANGUAGES,
  OPEN_STATUSES,
  REVISION_STATUSES,
  type Language,
  type RevisionStatus,
} from './revision-rules.js';
import { ScopeService } from './scope.service.js';

/** What the Owner's review queue lists by default: versions waiting for a decision. */
export const QUEUE_DEFAULT: readonly RevisionStatus[] = ['SUBMITTED', 'IN_REVIEW'];

/** Reads for the admin screens. Everything an editor asks for is checked against their scope. */
@Injectable()
export class AdminReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  /**
   * The courses, books and sections the actor may work on (an editor: only what is assigned; the
   * Owner: everything that has sections), including ones that are not published yet. This is where
   * the admin screens start. `waiting` counts versions in progress in each section.
   */
  async workspace(actor: AdminActor) {
    const grants = await this.scope.grantsOf(actor);
    if (actor.role !== 'OWNER' && grants.length === 0) return { courses: [] };
    const whole = grants.filter((grant) => grant.bookId === null).map((grant) => grant.courseId);
    const some = grants.filter((grant) => grant.bookId !== null);
    const reach =
      actor.role === 'OWNER'
        ? {}
        : {
            OR: [
              { courseId: { in: whole } },
              ...some.map((grant) => ({ courseId: grant.courseId, id: grant.bookId as string })),
            ],
          };
    const books = await this.prisma.book.findMany({
      where: { ...reach, sections: { some: {} } },
      orderBy: [{ course: { sequence: 'asc' } }, { sequence: 'asc' }, { titleEn: 'asc' }],
      select: {
        id: true,
        titleEn: true,
        titleBn: true,
        publicationStatus: true,
        course: { select: { id: true, code: true, titleEn: true, sequence: true } },
        sections: {
          orderBy: { sequence: 'asc' },
          select: {
            id: true,
            sequence: true,
            titleEn: true,
            titleBn: true,
            publicationStatus: true,
            items: {
              where: { revisions: { some: { status: { in: [...OPEN_STATUSES] } } } },
              select: { id: true },
            },
          },
        },
      },
    });
    const courses = new Map<
      string,
      { id: string; code: string; titleEn: string; books: unknown[] }
    >();
    for (const { course, sections, ...book } of books) {
      const entry = courses.get(course.id) ?? {
        id: course.id,
        code: course.code,
        titleEn: course.titleEn,
        books: [],
      };
      entry.books.push({
        ...book,
        sections: sections.map(({ items, ...section }) => ({ ...section, waiting: items.length })),
      });
      courses.set(course.id, entry);
    }
    return { courses: [...courses.values()] };
  }

  /** A section with its units; for each language the live version and the working copy. */
  async section(actor: AdminActor, sectionId: string) {
    await this.scope.requireSection(actor, sectionId);
    const section = await this.prisma.bookSection.findUniqueOrThrow({
      where: { id: sectionId },
      select: {
        id: true,
        bookId: true,
        sequence: true,
        titleEn: true,
        titleBn: true,
        publicationStatus: true,
        contentUpdatedAt: true,
        items: {
          // Editors do not see archived units; the Owner does, so they can be brought back.
          where: actor.role === 'OWNER' ? {} : { archivedAt: null },
          select: {
            id: true,
            kind: true,
            sequence: true,
            archivedAt: true,
            supportsItemId: true,
            questionType: true,
            revisions: {
              where: { status: { in: ['PUBLISHED', ...OPEN_STATUSES] } },
            },
          },
        },
      },
    });
    const { items, ...rest } = section;
    const units = [...items]
      .sort(
        (a, b) =>
          STUDY_KINDS.indexOf(a.kind) - STUDY_KINDS.indexOf(b.kind) || a.sequence - b.sequence,
      )
      .map(({ revisions, ...unit }) => ({
        ...unit,
        languages: Object.fromEntries(
          LANGUAGES.map((language) => [
            language,
            {
              published:
                revisions.find((r) => r.language === language && r.status === 'PUBLISHED') ?? null,
              working:
                revisions.find((r) => r.language === language && r.status !== 'PUBLISHED') ?? null,
            },
          ]),
        ),
      }));
    return { ...rest, units };
  }

  async revision(actor: AdminActor, revisionId: string) {
    const revision = await this.prisma.contentRevision.findUnique({ where: { id: revisionId } });
    if (!revision) throw new NotFoundException('Version not found');
    const context = await this.scope.requireItem(actor, revision.itemId);
    const events = await this.prisma.contentEvent.findMany({
      where: { entityType: 'REVISION', entityId: revisionId },
      orderBy: { createdAt: 'asc' },
      include: { actor: { select: { displayName: true, email: true } } },
    });
    return {
      ...revision,
      kind: context.kind,
      sectionId: context.sectionId,
      events: events.map(({ actor: who, ...event }) => ({
        ...event,
        actorName: who ? (who.displayName ?? who.email) : null,
      })),
    };
  }

  /** Every version of one language of a unit, newest first, with what happened to each. */
  async history(actor: AdminActor, itemId: string, language: Language) {
    await this.scope.requireItem(actor, itemId);
    const revisions = await this.prisma.contentRevision.findMany({
      where: { itemId, language },
      orderBy: { versionNumber: 'desc' },
    });
    const events = await this.prisma.contentEvent.findMany({
      where: { entityType: 'REVISION', entityId: { in: revisions.map((r) => r.id) } },
      orderBy: { createdAt: 'asc' },
      include: { actor: { select: { displayName: true, email: true } } },
    });
    return revisions.map((revision) => ({
      ...revision,
      events: events
        .filter((event) => event.entityId === revision.id)
        .map(({ actor: who, ...event }) => ({
          ...event,
          actorName: who ? (who.displayName ?? who.email) : null,
        })),
    }));
  }

  /**
   * Two versions of the same unit and language side by side, for the review screen (the screen
   * draws the differences). `to` is "published" (the live version), "previous" (the version before
   * this one) or the id of another version of the same unit and language.
   */
  async compare(actor: AdminActor, revisionId: string, to: string) {
    const from = await this.prisma.contentRevision.findUnique({ where: { id: revisionId } });
    if (!from) throw new NotFoundException('Version not found');
    await this.scope.requireItem(actor, from.itemId);
    const same = { itemId: from.itemId, language: from.language };
    let other;
    if (to === 'published') {
      other = await this.prisma.contentRevision.findFirst({
        where: { ...same, status: 'PUBLISHED' },
      });
    } else if (to === 'previous') {
      other = await this.prisma.contentRevision.findFirst({
        where: { ...same, versionNumber: { lt: from.versionNumber } },
        orderBy: { versionNumber: 'desc' },
      });
    } else {
      other = await this.prisma.contentRevision.findUnique({ where: { id: to } });
      if (other && (other.itemId !== from.itemId || other.language !== from.language)) {
        throw new BadRequestException('Both versions must be of the same unit and language');
      }
      if (!other) throw new NotFoundException('Version to compare with not found');
    }
    return { from, to: other ?? null };
  }

  /** The Owner's review queue, oldest submission first. */
  async queue(actor: AdminActor, statuses: readonly RevisionStatus[] = QUEUE_DEFAULT) {
    assertOwner(actor, 'The review queue');
    const rows = await this.prisma.contentRevision.findMany({
      where: { status: { in: [...statuses] } },
      orderBy: [{ submittedAt: 'asc' }, { createdAt: 'asc' }],
      take: 200,
      select: {
        id: true,
        itemId: true,
        language: true,
        versionNumber: true,
        status: true,
        origin: true,
        submittedAt: true,
        updatedAt: true,
        reviewComment: true,
        author: { select: { displayName: true, email: true } },
        item: {
          select: {
            kind: true,
            sectionId: true,
            section: {
              select: {
                titleEn: true,
                book: { select: { id: true, titleEn: true } },
              },
            },
          },
        },
      },
    });
    return rows.map(({ author, item, ...row }) => ({
      ...row,
      authorName: author ? (author.displayName ?? author.email) : null,
      kind: item.kind,
      sectionId: item.sectionId,
      sectionTitle: item.section.titleEn,
      bookId: item.section.book.id,
      bookTitle: item.section.book.titleEn,
    }));
  }

  async dashboard(actor: AdminActor) {
    assertOwner(actor, 'The dashboard');
    const [byStatus, books, editors, recent] = await Promise.all([
      this.prisma.contentRevision.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.book.groupBy({ by: ['publicationStatus'], _count: { _all: true } }),
      this.prisma.user.count({ where: { role: 'EDITOR', disabledAt: null } }),
      this.prisma.contentEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 20,
        include: { actor: { select: { displayName: true, email: true } } },
      }),
    ]);
    const revisions = Object.fromEntries(REVISION_STATUSES.map((status) => [status, 0]));
    for (const row of byStatus) revisions[row.status] = row._count._all;
    return {
      revisions,
      books: Object.fromEntries(books.map((row) => [row.publicationStatus, row._count._all])),
      editors,
      recentActivity: recent.map(({ actor: who, ...event }) => ({
        ...event,
        actorName: who ? (who.displayName ?? who.email) : null,
      })),
    };
  }
}

import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { assertOwner, type AdminActor } from '../admin/actor.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { DecisionInput, ListFilter, SubmissionInput } from './suggestion-rules.js';

const PUBLISHED = 'PUBLISHED' as const;

/** Reader suggestions: stored apart from study content, and never able to change it. */
@Injectable()
export class SuggestionsService {
  constructor(private readonly prisma: PrismaService) {}

  /** A reader's suggestion. It always starts as PENDING and touches no study content. */
  async submit(input: SubmissionInput): Promise<void> {
    if (input.robot) return; // pretend to succeed; store nothing
    const book = await this.prisma.book.findFirst({
      where: {
        id: input.bookId,
        publicationStatus: PUBLISHED,
        course: { publicationStatus: PUBLISHED },
      },
      select: { id: true },
    });
    if (!book) throw new NotFoundException('Book not found');
    if (input.sectionId) {
      const section = await this.prisma.bookSection.findFirst({
        where: { id: input.sectionId, bookId: book.id, publicationStatus: PUBLISHED },
        select: { id: true },
      });
      if (!section) throw new UnprocessableEntityException('That section is not part of this book');
    }
    await this.prisma.suggestion.create({
      data: {
        bookId: book.id,
        sectionId: input.sectionId,
        kind: input.kind as Prisma.SuggestionCreateInput['kind'],
        message: input.message,
        contact: input.contact,
      },
    });
  }

  private where(filter: ListFilter): Prisma.SuggestionWhereInput {
    const book: Prisma.BookWhereInput = {};
    if (filter.courseId) book.courseId = filter.courseId;
    if (filter.levelId) book.course = { syllabus: { academicLevelId: filter.levelId } };
    return {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.bookId ? { bookId: filter.bookId } : {}),
      ...(filter.sectionId ? { sectionId: filter.sectionId } : {}),
      ...(filter.kind ? { kind: filter.kind as Prisma.SuggestionWhereInput['kind'] } : {}),
      ...(Object.keys(book).length > 0 ? { book } : {}),
    };
  }

  private static readonly CONTEXT = {
    book: {
      select: {
        id: true,
        titleEn: true,
        titleBn: true,
        course: {
          select: {
            id: true,
            code: true,
            titleEn: true,
            titleBn: true,
            syllabus: {
              select: {
                universityId: true,
                programLevel: {
                  select: { level: { select: { id: true, nameEn: true, nameBn: true } } },
                },
              },
            },
          },
        },
      },
    },
    section: { select: { id: true, sequence: true, titleEn: true, titleBn: true } },
  } as const;

  private static present(row: {
    id: string;
    message: string;
    contact: string | null;
    kind: string | null;
    status: string;
    reviewNote: string | null;
    reviewedAt: Date | null;
    createdAt: Date;
    book: {
      id: string;
      titleEn: string;
      titleBn: string | null;
      course: {
        id: string;
        code: string;
        titleEn: string;
        titleBn: string | null;
        syllabus: {
          universityId: string;
          programLevel: { level: { id: string; nameEn: string; nameBn: string | null } };
        };
      };
    };
    section: { id: string; sequence: number; titleEn: string; titleBn: string | null } | null;
  }) {
    return {
      id: row.id,
      message: row.message,
      contact: row.contact,
      kind: row.kind,
      status: row.status,
      reviewNote: row.reviewNote,
      reviewedAt: row.reviewedAt,
      createdAt: row.createdAt,
      level: row.book.course.syllabus.programLevel.level,
      course: {
        id: row.book.course.id,
        code: row.book.course.code,
        titleEn: row.book.course.titleEn,
        titleBn: row.book.course.titleBn,
      },
      book: { id: row.book.id, titleEn: row.book.titleEn, titleBn: row.book.titleBn },
      section: row.section,
    };
  }

  /** Newest first. Owner only. */
  async list(actor: AdminActor, filter: ListFilter) {
    assertOwner(actor, 'The suggestion inbox');
    const where = this.where(filter);
    const [rows, total, counts] = await Promise.all([
      this.prisma.suggestion.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: filter.skip,
        take: filter.take,
        include: SuggestionsService.CONTEXT,
      }),
      this.prisma.suggestion.count({ where }),
      this.prisma.suggestion.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    const byStatus: Record<string, number> = {
      PENDING: 0,
      ACCEPTED: 0,
      REJECTED: 0,
      IMPLEMENTED: 0,
    };
    for (const entry of counts) byStatus[entry.status] = entry._count._all;
    return {
      items: rows.map((row) => SuggestionsService.present(row)),
      total,
      pageSize: filter.take,
      page: Math.floor(filter.skip / filter.take) + 1,
      statusCounts: byStatus,
    };
  }

  async get(actor: AdminActor, id: string) {
    assertOwner(actor, 'The suggestion inbox');
    const row = await this.prisma.suggestion.findUnique({
      where: { id },
      include: SuggestionsService.CONTEXT,
    });
    if (!row) throw new NotFoundException('Suggestion not found');
    return SuggestionsService.present(row);
  }

  /**
   * Year -> subject -> book -> section choices for the inbox filters, limited to what has at least
   * one suggestion. Owner only.
   */
  async filterOptions(actor: AdminActor) {
    assertOwner(actor, 'The suggestion inbox');
    const rows = await this.prisma.suggestion.findMany({
      distinct: ['bookId', 'sectionId'],
      select: {
        book: {
          select: {
            id: true,
            titleEn: true,
            titleBn: true,
            course: {
              select: {
                id: true,
                code: true,
                titleEn: true,
                titleBn: true,
                syllabus: {
                  select: {
                    programLevel: {
                      select: { level: { select: { id: true, nameEn: true, nameBn: true } } },
                    },
                  },
                },
              },
            },
          },
        },
        section: { select: { id: true, sequence: true, titleEn: true, titleBn: true } },
      },
    });
    const levels = new Map<string, { id: string; nameEn: string; nameBn: string | null }>();
    const courses = new Map<
      string,
      { id: string; levelId: string; code: string; titleEn: string; titleBn: string | null }
    >();
    const books = new Map<
      string,
      { id: string; courseId: string; titleEn: string; titleBn: string | null }
    >();
    const sections = new Map<
      string,
      { id: string; bookId: string; sequence: number; titleEn: string; titleBn: string | null }
    >();
    for (const row of rows) {
      const level = row.book.course.syllabus.programLevel.level;
      levels.set(level.id, level);
      const course = row.book.course;
      courses.set(course.id, {
        id: course.id,
        levelId: level.id,
        code: course.code,
        titleEn: course.titleEn,
        titleBn: course.titleBn,
      });
      books.set(row.book.id, {
        id: row.book.id,
        courseId: course.id,
        titleEn: row.book.titleEn,
        titleBn: row.book.titleBn,
      });
      if (row.section) sections.set(row.section.id, { ...row.section, bookId: row.book.id });
    }
    return {
      levels: [...levels.values()],
      courses: [...courses.values()],
      books: [...books.values()],
      sections: [...sections.values()].sort((a, b) => a.sequence - b.sequence),
    };
  }

  /**
   * Records the Owner's decision. Only the suggestion row changes: accepting a suggestion never
   * edits study material (the Owner does that by hand in the editor).
   */
  async decide(actor: AdminActor, id: string, input: DecisionInput) {
    assertOwner(actor, 'Deciding on a suggestion');
    const current = await this.prisma.suggestion.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current) throw new NotFoundException('Suggestion not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.suggestion.update({
        where: { id },
        data: {
          status: input.status,
          ...(input.reviewNote !== undefined ? { reviewNote: input.reviewNote } : {}),
          // back to PENDING clears the decision (the database rule needs both set for any other status)
          reviewedAt: input.status === 'PENDING' ? null : new Date(),
          reviewedById: input.status === 'PENDING' ? null : actor.id,
        },
      });
      await tx.contentEvent.create({
        data: {
          entityType: 'SUGGESTION',
          entityId: id,
          action: 'decided',
          fromStatus: current.status,
          toStatus: input.status,
          actorId: actor.id,
        },
      });
    });
    return this.get(actor, id);
  }
}

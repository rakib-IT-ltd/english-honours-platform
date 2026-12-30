import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import { PUBLIC_ITEM, PUBLIC_ITEM_SELECT, shapePublicItem } from './public-items.js';
import { STUDY_KINDS, type StudyKind } from './study-kinds.js';

const PUBLISHED = 'PUBLISHED' as const;

/** A section is public only when it, its book and the book's course are all PUBLISHED. */
const PUBLIC_SECTION = {
  publicationStatus: PUBLISHED,
  book: { publicationStatus: PUBLISHED, course: { publicationStatus: PUBLISHED } },
} as const;

const ITEM_ORDER = [{ sequence: 'asc' }] as const;

@Injectable()
export class StudyService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertBook(bookId: string) {
    const book = await this.prisma.book.findFirst({
      where: { id: bookId, publicationStatus: PUBLISHED, course: { publicationStatus: PUBLISHED } },
      select: { id: true },
    });
    if (!book) throw new NotFoundException(`Book ${bookId} not found`);
  }

  /** The published sections of a book, with the kinds of material each one has. */
  async listSections(bookId: string) {
    await this.assertBook(bookId);
    const sections = await this.prisma.bookSection.findMany({
      where: { bookId, ...PUBLIC_SECTION },
      orderBy: { sequence: 'asc' },
      include: { items: { where: PUBLIC_ITEM, select: { kind: true } } },
    });
    return (
      sections
        .map(({ items, ...section }) => ({
          ...section,
          // A fixed order (the order of STUDY_KINDS), not whatever order the database returned them in.
          availableKinds: STUDY_KINDS.filter((kind) => items.some((item) => item.kind === kind)),
        }))
        // The book's question bank shows only once it has a question.
        .filter((section) => !section.isQuestionBank || section.availableKinds.length > 0)
    );
  }

  /** One section with all its items and its neighbours for guided reading. */
  async getSection(id: string) {
    const section = await this.prisma.bookSection.findFirst({
      where: { id, ...PUBLIC_SECTION },
      include: {
        items: {
          where: PUBLIC_ITEM,
          orderBy: [{ kind: 'asc' }, ...ITEM_ORDER],
          select: PUBLIC_ITEM_SELECT,
        },
      },
    });
    if (!section) throw new NotFoundException(`Section ${id} not found`);
    const [previous, next] = await Promise.all([
      this.prisma.bookSection.findFirst({
        where: {
          bookId: section.bookId,
          ...PUBLIC_SECTION,
          isQuestionBank: false,
          sequence: { lt: section.sequence },
        },
        orderBy: { sequence: 'desc' },
        select: { id: true },
      }),
      this.prisma.bookSection.findFirst({
        where: {
          bookId: section.bookId,
          ...PUBLIC_SECTION,
          isQuestionBank: false,
          sequence: { gt: section.sequence },
        },
        orderBy: { sequence: 'asc' },
        select: { id: true },
      }),
    ]);
    return {
      ...section,
      items: section.items.map(shapePublicItem),
      previousSectionId: previous?.id ?? null,
      nextSectionId: next?.id ?? null,
    };
  }

  /** One kind of material across all published sections of a book (sections with none are left out). */
  async listResource(bookId: string, kind: StudyKind) {
    await this.assertBook(bookId);
    const sections = await this.prisma.bookSection.findMany({
      where: { bookId, ...PUBLIC_SECTION, items: { some: { kind, ...PUBLIC_ITEM } } },
      orderBy: { sequence: 'asc' },
      select: {
        id: true,
        sequence: true,
        titleEn: true,
        titleBn: true,
        isSample: true,
        isQuestionBank: true,
        items: {
          where: { kind, ...PUBLIC_ITEM },
          orderBy: [...ITEM_ORDER],
          select: PUBLIC_ITEM_SELECT,
        },
      },
    });
    return sections.map((section) => ({ ...section, items: section.items.map(shapePublicItem) }));
  }

  // ----- the signed-in student's own data -----

  private async publicSection(sectionId: string) {
    const section = await this.prisma.bookSection.findFirst({
      where: { id: sectionId, ...PUBLIC_SECTION },
      select: { id: true },
    });
    if (!section) throw new NotFoundException(`Section ${sectionId} not found`);
  }

  async myStudy(userId: string, bookId: string) {
    await this.assertBook(bookId);
    const inBook = { section: { bookId, ...PUBLIC_SECTION } };
    const [progress, bookmarks, notes] = await Promise.all([
      this.prisma.sectionProgress.findMany({
        where: { userId, ...inBook },
        orderBy: { openedAt: 'desc' },
      }),
      this.prisma.bookmark.findMany({ where: { userId, ...inBook }, select: { sectionId: true } }),
      this.prisma.studyNote.findMany({
        where: { userId, ...inBook },
        orderBy: { section: { sequence: 'asc' } },
        select: { sectionId: true, body: true, updatedAt: true },
      }),
    ]);
    return {
      completedSectionIds: progress.filter((p) => p.completedAt).map((p) => p.sectionId),
      lastSectionId: progress[0]?.sectionId ?? null,
      bookmarkedSectionIds: bookmarks.map((b) => b.sectionId),
      notes: notes.map((n) => ({ ...n, updatedAt: n.updatedAt.toISOString() })),
    };
  }

  /**
   * The word of the day: one published vocabulary entry, the same for everybody all day. The day
   * is the calendar day in Bangladesh (UTC+6); the entry is chosen by day number, so it changes at
   * midnight and cycles through all published entries. `word` is null until a vocabulary entry
   * has been published.
   */
  async wordOfTheDay(now: Date = new Date()) {
    const today = new Date(now.getTime() + 6 * 3600 * 1000).toISOString().slice(0, 10);
    const dayNumber = Math.floor(Date.parse(`${today}T00:00:00Z`) / 86_400_000);
    const where = {
      status: 'PUBLISHED' as const,
      language: 'en',
      text: { not: null },
      item: { kind: 'VOCABULARY' as const, archivedAt: null, section: PUBLIC_SECTION },
    };
    const total = await this.prisma.contentRevision.count({ where });
    if (total === 0) return { date: today, word: null };
    const [pick] = await this.prisma.contentRevision.findMany({
      where,
      orderBy: { itemId: 'asc' },
      skip: dayNumber % total,
      take: 1,
      select: {
        itemId: true,
        text: true,
        note: true,
        example: true,
        item: {
          select: {
            section: {
              select: {
                id: true,
                bookId: true,
                titleEn: true,
                titleBn: true,
                book: { select: { titleEn: true, titleBn: true } },
              },
            },
          },
        },
      },
    });
    if (!pick?.text) return { date: today, word: null };
    const bangla = await this.prisma.contentRevision.findFirst({
      where: { itemId: pick.itemId, language: 'bn', status: 'PUBLISHED' },
      select: { text: true },
    });
    const { section } = pick.item;
    return {
      date: today,
      word: {
        itemId: pick.itemId,
        word: pick.text,
        meaningBn: bangla?.text ?? null,
        noteEn: pick.note,
        exampleEn: pick.example,
        bookId: section.bookId,
        bookTitleEn: section.book.titleEn,
        bookTitleBn: section.book.titleBn,
        sectionId: section.id,
        sectionTitleEn: section.titleEn,
        sectionTitleBn: section.titleBn,
      },
    };
  }

  /**
   * Where the student left off, across all books: the section opened most recently. When it was
   * finished, the next unfinished part of the same book is offered instead. The question bank is
   * not a part to read, so it is never offered. `current` is null when nothing was opened yet.
   */
  async continueReading(userId: string) {
    const readable = { ...PUBLIC_SECTION, isQuestionBank: false };
    const pick = {
      id: true,
      bookId: true,
      sequence: true,
      titleEn: true,
      titleBn: true,
      book: { select: { titleEn: true, titleBn: true } },
    } as const;
    const last = await this.prisma.sectionProgress.findFirst({
      where: { userId, section: readable },
      orderBy: { openedAt: 'desc' },
      select: { completedAt: true, section: { select: pick } },
    });
    if (!last) return { current: null };
    let target = last.section;
    if (last.completedAt) {
      const next = await this.prisma.bookSection.findFirst({
        where: {
          bookId: target.bookId,
          ...readable,
          sequence: { gt: target.sequence },
          sectionProgress: { none: { userId, completedAt: { not: null } } },
        },
        orderBy: { sequence: 'asc' },
        select: pick,
      });
      if (next) target = next;
    }
    const [total, done] = await Promise.all([
      this.prisma.bookSection.count({ where: { bookId: target.bookId, ...readable } }),
      this.prisma.sectionProgress.count({
        where: {
          userId,
          completedAt: { not: null },
          section: { bookId: target.bookId, ...readable },
        },
      }),
    ]);
    return {
      current: {
        bookId: target.bookId,
        bookTitleEn: target.book.titleEn,
        bookTitleBn: target.book.titleBn,
        sectionId: target.id,
        sectionTitleEn: target.titleEn,
        sectionTitleBn: target.titleBn,
        completedSections: done,
        totalSections: total,
        allDone: total > 0 && done >= total,
      },
    };
  }

  /** Records that the section was opened, and optionally completed or reopened. */
  async setProgress(userId: string, sectionId: string, completed: boolean) {
    await this.publicSection(sectionId);
    await this.prisma.sectionProgress.upsert({
      where: { userId_sectionId: { userId, sectionId } },
      create: { userId, sectionId, completedAt: completed ? new Date() : null },
      update: { openedAt: new Date(), completedAt: completed ? new Date() : null },
    });
  }

  async addBookmark(userId: string, sectionId: string) {
    await this.publicSection(sectionId);
    await this.prisma.bookmark.upsert({
      where: { userId_sectionId: { userId, sectionId } },
      create: { userId, sectionId },
      update: {},
    });
  }

  async removeBookmark(userId: string, sectionId: string) {
    await this.prisma.bookmark.deleteMany({ where: { userId, sectionId } });
  }

  async saveNote(userId: string, sectionId: string, body: string) {
    await this.publicSection(sectionId);
    const note = await this.prisma.studyNote.upsert({
      where: { userId_sectionId: { userId, sectionId } },
      create: { userId, sectionId, body },
      update: { body },
      select: { sectionId: true, body: true, updatedAt: true },
    });
    return { ...note, updatedAt: note.updatedAt.toISOString() };
  }

  async removeNote(userId: string, sectionId: string) {
    await this.prisma.studyNote.deleteMany({ where: { userId, sectionId } });
  }
}

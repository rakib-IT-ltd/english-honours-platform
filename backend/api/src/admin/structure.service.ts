import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import { assertOwner, type AdminActor } from './actor.js';

type Tx = Prisma.TransactionClient;

export const PUBLICATION_STATUSES = ['DRAFT', 'IN_REVIEW', 'APPROVED', 'PUBLISHED'] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

export function isPublicationStatus(value: unknown): value is PublicationStatus {
  return typeof value === 'string' && (PUBLICATION_STATUSES as readonly string[]).includes(value);
}

/** The details of a book an Owner may edit. The course, order and status have their own routes. */
export interface BookFields {
  titleEn: string;
  titleBn: string | null;
  author: string | null;
  publisher: string | null;
  edition: string | null;
  publicationYear: number | null;
  description: string | null;
  genre: string | null;
}

export interface SectionFields {
  titleEn: string;
  titleBn: string | null;
  subtitleEn: string | null;
  subtitleBn: string | null;
}

/** Parks a section while two numbers are swapped (numbers must stay positive and unique per book). */
const TEMPORARY_SEQUENCE = 1_000_000_000;

const BOOK_LIMITS: Record<keyof Omit<BookFields, 'publicationYear'>, number> = {
  titleEn: 300,
  titleBn: 300,
  author: 200,
  publisher: 200,
  edition: 100,
  description: 5000,
  genre: 100,
};
const SECTION_LIMITS: Record<keyof SectionFields, number> = {
  titleEn: 300,
  titleBn: 300,
  subtitleEn: 300,
  subtitleBn: 300,
};

/** Trims; empty becomes null. Throws 422 for text that is too long. */
function cleanText(field: string, value: string | null | undefined, max: number): string | null {
  if (value === null || value === undefined) return null;
  const text = value.replace(/\r\n/g, '\n').trim();
  if (text === '') return null;
  if (text.length > max)
    throw new UnprocessableEntityException(`${field} is longer than ${max} characters`);
  return text;
}

/**
 * Checks the changed fields of a book. Only the fields present in `patch` are touched; the title
 * may never be empty. Pure and exported so it is tested on its own.
 */
export function checkBookPatch(patch: Partial<BookFields>): Partial<BookFields> {
  const out: Partial<BookFields> = {};
  for (const key of Object.keys(BOOK_LIMITS) as (keyof typeof BOOK_LIMITS)[]) {
    if (!(key in patch)) continue;
    const value = cleanText(key, patch[key] ?? null, BOOK_LIMITS[key]);
    if (key === 'titleEn') {
      if (value === null) throw new UnprocessableEntityException('The English title is required');
      out.titleEn = value;
    } else {
      out[key] = value;
    }
  }
  if ('publicationYear' in patch) {
    const year = patch.publicationYear ?? null;
    if (year !== null && (!Number.isInteger(year) || year < 1000 || year > 2200)) {
      throw new UnprocessableEntityException('The publication year is not valid');
    }
    out.publicationYear = year;
  }
  return out;
}

export function checkSectionPatch(patch: Partial<SectionFields>): Partial<SectionFields> {
  const out: Partial<SectionFields> = {};
  for (const key of Object.keys(SECTION_LIMITS) as (keyof SectionFields)[]) {
    if (!(key in patch)) continue;
    const value = cleanText(key, patch[key] ?? null, SECTION_LIMITS[key]);
    if (key === 'titleEn') {
      if (value === null) throw new UnprocessableEntityException('The English title is required');
      out.titleEn = value;
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Editing the skeleton the study material hangs on: books ("Academic Texts") and their sections.
 * Owner only. Courses, syllabuses, universities and programs are NOT editable here: they come from
 * verified official documents. Nothing is ever deleted; hiding is done through the status. Every
 * change is written to the audit trail in the same transaction.
 */
@Injectable()
export class StructureService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every course with its books, so the Owner can find the place to work (courses are read-only). */
  async tree(actor: AdminActor) {
    assertOwner(actor, 'Structure editing');
    const courses = await this.prisma.course.findMany({
      orderBy: [{ sequence: 'asc' }, { code: 'asc' }],
      select: {
        id: true,
        code: true,
        titleEn: true,
        publicationStatus: true,
        books: {
          orderBy: [{ sequence: 'asc' }, { titleEn: 'asc' }],
          select: {
            id: true,
            titleEn: true,
            publicationStatus: true,
            _count: { select: { sections: true } },
          },
        },
      },
    });
    return {
      courses: courses.map((course) => ({
        ...course,
        books: course.books.map(({ _count, ...book }) => ({
          ...book,
          sectionCount: _count.sections,
        })),
      })),
    };
  }

  async book(actor: AdminActor, bookId: string) {
    assertOwner(actor, 'Structure editing');
    const book = await this.prisma.book.findUnique({
      where: { id: bookId },
      include: {
        course: { select: { id: true, code: true, titleEn: true, publicationStatus: true } },
        sections: {
          orderBy: { sequence: 'asc' },
          select: {
            id: true,
            sequence: true,
            titleEn: true,
            titleBn: true,
            subtitleEn: true,
            subtitleBn: true,
            publicationStatus: true,
            isSample: true,
            isQuestionBank: true,
            updatedAt: true,
            _count: { select: { items: true } },
          },
        },
      },
    });
    if (!book) throw new NotFoundException('Book not found');
    const { sections, ...rest } = book;
    return {
      ...rest,
      sections: sections.map(({ _count, ...section }) => ({ ...section, unitCount: _count.items })),
    };
  }

  async createBook(actor: AdminActor, courseId: string, input: Partial<BookFields>) {
    assertOwner(actor, 'Adding a book');
    const fields = checkBookPatch(input);
    if (!fields.titleEn) throw new UnprocessableEntityException('The English title is required');
    return this.prisma.$transaction(async (tx) => {
      const course = await tx.course.findUnique({ where: { id: courseId }, select: { id: true } });
      if (!course) throw new NotFoundException('Course not found');
      const last = await tx.book.findFirst({
        where: { courseId },
        orderBy: { sequence: 'desc' },
        select: { sequence: true },
      });
      const book = await tx.book.create({
        data: {
          courseId,
          sequence: (last?.sequence ?? 0) + 1,
          publicationStatus: 'DRAFT',
          ...fields,
          titleEn: fields.titleEn as string,
        },
      });
      // Every book gets its one question bank (all the book's questions and answers live there).
      await tx.bookSection.create({
        data: {
          bookId: book.id,
          sequence: 1,
          titleEn: 'Questions & Answers',
          titleBn: 'প্রশ্ন ও উত্তর',
          publicationStatus: 'PUBLISHED',
          isSample: false,
          isQuestionBank: true,
        },
      });
      await this.event(tx, 'BOOK', book.id, 'BOOK_CREATED', actor.id, book.titleEn, null, 'DRAFT');
      return book;
    });
  }

  /** Changes book details. `expectedUpdatedAt` must be the value the editor loaded (else 409). */
  async updateBook(
    actor: AdminActor,
    bookId: string,
    patch: Partial<BookFields>,
    expectedUpdatedAt: string,
  ) {
    assertOwner(actor, 'Editing a book');
    const fields = checkBookPatch(patch);
    const names = Object.keys(fields);
    if (names.length === 0) throw new BadRequestException('Nothing to change');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.book.findUnique({ where: { id: bookId } });
      if (!current) throw new NotFoundException('Book not found');
      const changed = names.filter(
        (name) => current[name as keyof BookFields] !== fields[name as keyof BookFields],
      );
      const done = await tx.book.updateMany({
        where: { id: bookId, updatedAt: new Date(expectedUpdatedAt) },
        data: fields,
      });
      if (done.count !== 1) throw new ConflictException('This book was changed meanwhile. Reload.');
      if (changed.length > 0) {
        await this.event(tx, 'BOOK', bookId, 'BOOK_UPDATED', actor.id, changed.join(', '));
      }
      return tx.book.findUniqueOrThrow({ where: { id: bookId } });
    });
  }

  async setBookStatus(actor: AdminActor, bookId: string, status: PublicationStatus) {
    assertOwner(actor, 'Changing the status of a book');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.book.findUnique({
        where: { id: bookId },
        select: { publicationStatus: true },
      });
      if (!current) throw new NotFoundException('Book not found');
      if (current.publicationStatus === status)
        throw new ConflictException('It already has this status');
      const done = await tx.book.updateMany({
        where: { id: bookId, publicationStatus: current.publicationStatus },
        data: { publicationStatus: status },
      });
      if (done.count !== 1) throw new ConflictException('This book was changed meanwhile. Reload.');
      await this.event(
        tx,
        'BOOK',
        bookId,
        'STATUS_CHANGED',
        actor.id,
        null,
        current.publicationStatus,
        status,
      );
      // Students' devices must notice: every section of the book is marked as changed.
      await tx.bookSection.updateMany({
        where: { bookId },
        data: { contentUpdatedAt: new Date() },
      });
      return tx.book.findUniqueOrThrow({ where: { id: bookId } });
    });
  }

  async createSection(actor: AdminActor, bookId: string, input: Partial<SectionFields>) {
    assertOwner(actor, 'Adding a section');
    const fields = checkSectionPatch(input);
    if (!fields.titleEn) throw new UnprocessableEntityException('The English title is required');
    return this.prisma.$transaction((tx) => this.createSectionIn(tx, actor.id, bookId, fields));
  }

  /**
   * Adds a section (a draft) at the end of a book's reading sections, inside the caller's
   * transaction, so the Content Studio can create a section and its first unit as one step.
   * The caller has already checked the Owner role and the fields.
   */
  async createSectionIn(tx: Tx, actorId: string, bookId: string, fields: Partial<SectionFields>) {
    const book = await tx.book.findUnique({ where: { id: bookId }, select: { id: true } });
    if (!book) throw new NotFoundException('Book not found');
    const last = await tx.bookSection.findFirst({
      where: { bookId },
      orderBy: { sequence: 'desc' },
      select: { sequence: true },
    });
    // A new reading section goes before the book's question bank, which stays last.
    const bank = await tx.bookSection.findFirst({
      where: { bookId, isQuestionBank: true },
      select: { id: true, sequence: true },
    });
    let sequence = (last?.sequence ?? 0) + 1;
    if (bank) {
      sequence = bank.sequence;
      await tx.bookSection.update({
        where: { id: bank.id },
        data: { sequence: (last?.sequence ?? bank.sequence) + 1 },
      });
    }
    const section = await tx.bookSection.create({
      data: {
        bookId,
        sequence,
        publicationStatus: 'DRAFT',
        isSample: false,
        ...fields,
        titleEn: fields.titleEn as string,
      },
    });
    await this.event(
      tx,
      'SECTION',
      section.id,
      'SECTION_CREATED',
      actorId,
      section.titleEn,
      null,
      'DRAFT',
    );
    return section;
  }

  async updateSection(
    actor: AdminActor,
    sectionId: string,
    patch: Partial<SectionFields>,
    expectedUpdatedAt: string,
  ) {
    assertOwner(actor, 'Editing a section');
    const fields = checkSectionPatch(patch);
    const names = Object.keys(fields);
    if (names.length === 0) throw new BadRequestException('Nothing to change');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.bookSection.findUnique({ where: { id: sectionId } });
      if (!current) throw new NotFoundException('Section not found');
      const changed = names.filter(
        (name) => current[name as keyof SectionFields] !== fields[name as keyof SectionFields],
      );
      const done = await tx.bookSection.updateMany({
        where: { id: sectionId, updatedAt: new Date(expectedUpdatedAt) },
        data: { ...fields, ...(changed.length > 0 ? { contentUpdatedAt: new Date() } : {}) },
      });
      if (done.count !== 1) {
        throw new ConflictException('This section was changed meanwhile. Reload.');
      }
      if (changed.length > 0) {
        await this.event(tx, 'SECTION', sectionId, 'SECTION_UPDATED', actor.id, changed.join(', '));
      }
      return tx.bookSection.findUniqueOrThrow({ where: { id: sectionId } });
    });
  }

  async setSectionStatus(actor: AdminActor, sectionId: string, status: PublicationStatus) {
    assertOwner(actor, 'Changing the status of a section');
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.bookSection.findUnique({
        where: { id: sectionId },
        select: { publicationStatus: true, bookId: true },
      });
      if (!current) throw new NotFoundException('Section not found');
      if (current.publicationStatus === status)
        throw new ConflictException('It already has this status');
      const done = await tx.bookSection.updateMany({
        where: { id: sectionId, publicationStatus: current.publicationStatus },
        data: { publicationStatus: status, contentUpdatedAt: new Date() },
      });
      if (done.count !== 1) {
        throw new ConflictException('This section was changed meanwhile. Reload.');
      }
      // The "previous/next section" links of the other sections of the book change too, so
      // devices must refresh them all.
      await tx.bookSection.updateMany({
        where: { bookId: current.bookId },
        data: { contentUpdatedAt: new Date() },
      });
      await this.event(
        tx,
        'SECTION',
        sectionId,
        'STATUS_CHANGED',
        actor.id,
        null,
        current.publicationStatus,
        status,
      );
      return tx.bookSection.findUniqueOrThrow({ where: { id: sectionId } });
    });
  }

  /**
   * Moves a section one place up or down by swapping its number with its neighbour. Numbers are
   * unique per book, so the swap goes through a temporary (very large) number inside one transaction.
   */
  async moveSection(actor: AdminActor, sectionId: string, direction: 'up' | 'down') {
    assertOwner(actor, 'Reordering sections');
    return this.prisma.$transaction(async (tx) => {
      const section = await tx.bookSection.findUnique({
        where: { id: sectionId },
        select: { id: true, bookId: true, sequence: true, isQuestionBank: true },
      });
      if (!section) throw new NotFoundException('Section not found');
      if (section.isQuestionBank)
        throw new ConflictException('The Questions & Answers section always stays last');
      const neighbour = await tx.bookSection.findFirst({
        where: {
          bookId: section.bookId,
          isQuestionBank: false,
          sequence: direction === 'up' ? { lt: section.sequence } : { gt: section.sequence },
        },
        orderBy: { sequence: direction === 'up' ? 'desc' : 'asc' },
        select: { id: true, sequence: true },
      });
      if (!neighbour)
        throw new ConflictException(
          `It is already the ${direction === 'up' ? 'first' : 'last'} section`,
        );
      const now = new Date();
      await tx.bookSection.update({
        where: { id: section.id },
        data: { sequence: TEMPORARY_SEQUENCE },
      });
      await tx.bookSection.update({
        where: { id: neighbour.id },
        data: { sequence: section.sequence, contentUpdatedAt: now },
      });
      await tx.bookSection.update({
        where: { id: section.id },
        data: { sequence: neighbour.sequence, contentUpdatedAt: now },
      });
      await this.event(tx, 'SECTION', section.id, 'SECTION_MOVED', actor.id, direction);
      return { id: section.id, sequence: neighbour.sequence };
    });
  }

  private async event(
    tx: Tx,
    entityType: 'BOOK' | 'SECTION',
    entityId: string,
    action: string,
    actorId: string,
    comment: string | null,
    from: string | null = null,
    to: string | null = null,
  ) {
    await tx.contentEvent.create({
      data: { entityType, entityId, action, actorId, comment, fromStatus: from, toStatus: to },
    });
  }
}

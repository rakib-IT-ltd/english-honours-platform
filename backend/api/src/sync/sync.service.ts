import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PUBLIC_ITEM } from '../study/public-items.js';
import { PrismaService } from '../database/prisma.service.js';

const MAX_KNOWN = 500;
const MAX_ID_LENGTH = 64;

/** Reads the `known` query value (ids a device already holds) into a clean, bounded list. */
export function parseKnownIds(raw: string | undefined): string[] {
  if (!raw) return [];
  const ids = [
    ...new Set(
      raw
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean),
    ),
  ];
  if (ids.length > MAX_KNOWN) throw new BadRequestException('Too many section ids');
  if (ids.some((id) => id.length > MAX_ID_LENGTH)) throw new BadRequestException('Bad section id');
  return ids;
}

/**
 * What a device needs to keep a downloaded copy of a book up to date: which sections are public now
 * and when each last changed. Unpublished sections are never listed.
 */
@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  async manifest(bookId: string, known: string[]) {
    const book = await this.prisma.book.findFirst({
      where: {
        id: bookId,
        publicationStatus: 'PUBLISHED',
        course: { publicationStatus: 'PUBLISHED' },
      },
      select: { id: true },
    });
    if (!book) throw new NotFoundException(`Book ${bookId} not found`);
    const sections = await this.prisma.bookSection.findMany({
      where: {
        bookId,
        publicationStatus: 'PUBLISHED',
        // The book's question bank is offered only once it has a published question.
        OR: [{ isQuestionBank: false }, { items: { some: PUBLIC_ITEM } }],
      },
      orderBy: { sequence: 'asc' },
      select: { id: true, sequence: true, contentUpdatedAt: true },
    });
    const current = new Set(sections.map((section) => section.id));
    return {
      bookId,
      sections: sections.map((section) => ({
        id: section.id,
        sequence: section.sequence,
        contentUpdatedAt: section.contentUpdatedAt.toISOString(),
      })),
      // Only ids the device itself named, so nothing about unpublished sections is revealed.
      removed: known.filter((id) => !current.has(id)),
    };
  }
}

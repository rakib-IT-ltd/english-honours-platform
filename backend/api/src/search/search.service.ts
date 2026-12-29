import { Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service.js';

const PUBLISHED = 'PUBLISHED' as const;

/** A section is public only when it, its book and the book's course are all PUBLISHED. */
const PUBLIC_SECTION = {
  publicationStatus: PUBLISHED,
  book: { publicationStatus: PUBLISHED, course: { publicationStatus: PUBLISHED } },
} as const;

export const MIN_QUERY = 2;
export const MAX_QUERY = 80;
const MAX_BOOKS = 5;
const MAX_SECTIONS = 10;
const MAX_WRITERS = 5;
const MAX_WORKS = 5;
const MAX_ITEMS = 30;
const SNIPPET_RADIUS = 70;

/**
 * Cleans what the student typed: spaces collapsed, length capped, and the characters that mean
 * something special in a LIKE pattern removed so they can only ever match themselves.
 */
export function cleanQuery(raw: string | undefined): string {
  return (raw ?? '')
    .replace(/[%_\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_QUERY);
}

/** A short piece of `text` around the first match, with … where it was cut. */
export function snippetAround(text: string, query: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const at = flat.toLowerCase().indexOf(query.toLowerCase());
  if (at < 0)
    return flat.slice(0, SNIPPET_RADIUS * 2) + (flat.length > SNIPPET_RADIUS * 2 ? '…' : '');
  const start = Math.max(0, at - SNIPPET_RADIUS);
  const end = Math.min(flat.length, at + query.length + SNIPPET_RADIUS);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  /** Searches published books, sections and study material. Drafts and hidden items never appear. */
  async search(raw: string | undefined) {
    const query = cleanQuery(raw);
    if ([...query].length < MIN_QUERY)
      return { query, books: [], sections: [], items: [], writers: [], works: [] };
    const like = { contains: query, mode: 'insensitive' as const };

    const [books, sections, revisions, writers, works] = await Promise.all([
      this.prisma.book.findMany({
        where: {
          publicationStatus: PUBLISHED,
          course: { publicationStatus: PUBLISHED },
          OR: [{ titleEn: like }, { titleBn: like }, { author: like }],
        },
        orderBy: [{ sequence: 'asc' }, { titleEn: 'asc' }],
        take: MAX_BOOKS,
        select: { id: true, titleEn: true, titleBn: true, author: true },
      }),
      this.prisma.bookSection.findMany({
        where: {
          ...PUBLIC_SECTION,
          isQuestionBank: false,
          OR: [{ titleEn: like }, { titleBn: like }],
        },
        orderBy: [{ book: { sequence: 'asc' } }, { sequence: 'asc' }],
        take: MAX_SECTIONS,
        select: {
          id: true,
          bookId: true,
          titleEn: true,
          titleBn: true,
          book: { select: { titleEn: true, titleBn: true } },
        },
      }),
      this.prisma.contentRevision.findMany({
        where: {
          status: PUBLISHED,
          OR: [{ text: like }, { note: like }],
          item: { archivedAt: null, section: PUBLIC_SECTION },
        },
        orderBy: [{ publishedAt: 'desc' }, { id: 'asc' }],
        take: MAX_ITEMS * 3,
        select: {
          itemId: true,
          language: true,
          text: true,
          note: true,
          item: {
            select: {
              kind: true,
              section: {
                select: {
                  id: true,
                  bookId: true,
                  titleEn: true,
                  titleBn: true,
                  isQuestionBank: true,
                  book: { select: { titleEn: true, titleBn: true } },
                },
              },
            },
          },
        },
      }),
      // Writer profiles: only published writers (and published works of published writers).
      this.prisma.writer.findMany({
        where: {
          status: PUBLISHED,
          OR: [{ name: like }, { fullName: like }],
        },
        orderBy: [{ sortName: 'asc' }, { id: 'asc' }],
        take: MAX_WRITERS,
        select: { slug: true, name: true, nationality: true, occupation: true },
      }),
      this.prisma.writerWork.findMany({
        where: { status: PUBLISHED, title: like, writer: { status: PUBLISHED } },
        orderBy: [{ title: 'asc' }, { id: 'asc' }],
        take: MAX_WORKS,
        select: {
          slug: true,
          title: true,
          genre: true,
          writer: { select: { slug: true, name: true } },
        },
      }),
    ]);

    const seen = new Set<string>();
    const items = [];
    for (const row of revisions) {
      if (seen.has(row.itemId)) continue; // one hit per unit, even if both languages match
      seen.add(row.itemId);
      const inText = (row.text ?? '').toLowerCase().includes(query.toLowerCase());
      const field = inText ? ('text' as const) : ('note' as const);
      const source = (inText ? row.text : row.note) ?? '';
      const { section } = row.item;
      items.push({
        itemId: row.itemId,
        kind: row.item.kind,
        language: row.language,
        field,
        snippet: snippetAround(source, query),
        sectionId: section.id,
        sectionTitleEn: section.titleEn,
        sectionTitleBn: section.titleBn,
        isQuestionBank: section.isQuestionBank,
        bookId: section.bookId,
        bookTitleEn: section.book.titleEn,
        bookTitleBn: section.book.titleBn,
      });
      if (items.length >= MAX_ITEMS) break;
    }

    return {
      query,
      books,
      sections: sections.map(({ book, ...section }) => ({
        ...section,
        bookTitleEn: book.titleEn,
        bookTitleBn: book.titleBn,
      })),
      items,
      writers,
      works: works.map(({ writer, ...work }) => ({
        ...work,
        writerSlug: writer.slug,
        writerName: writer.name,
      })),
    };
  }
}

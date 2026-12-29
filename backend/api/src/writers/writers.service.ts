import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { sanitiseHtml } from '../common/rich-text.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';
import type { WriterSuggestionInput } from './writer-suggestions.js';
import {
  LITERARY_PERIODS,
  WORK_GENRES,
  WORK_SECTION_KEYS,
  WRITER_CATEGORIES,
  WRITER_SECTION_KEYS,
  directoryLetter,
  imageIsPublic,
  isCategory,
  isPeriod,
  type LiteraryPeriod,
  type WriterCategory,
} from './writer-rules.js';

export interface WriterListQuery {
  q?: string;
  period?: string;
  category?: string;
  nationality?: string;
  letter?: string;
  featured?: string;
  recent?: string;
}

const MAX_LIST = 200;

const IMAGE_SELECT = {
  id: true,
  imageId: true,
  role: true,
  sectionKey: true,
  inGallery: true,
  isPrimary: true,
  caption: true,
  explanation: true,
  connection: true,
  altText: true,
  sourceName: true,
  sourceUrl: true,
  creator: true,
  licence: true,
  licenceUrl: true,
  licenceVerified: true,
} satisfies Prisma.WriterImageSelect;

/** Reads for visitors. Only PUBLISHED writers and works, and only pictures that are fully recorded. */
@Injectable()
export class WritersService {
  constructor(private readonly prisma: PrismaService) {}

  /** A search term as plain text: no wildcards, no extra spaces, 2 to 80 characters (else none). */
  static cleanQuery(raw: string | undefined): string | null {
    const cleaned = (raw ?? '')
      .replace(/[%_\\]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80);
    return cleaned.length >= 2 ? cleaned : null;
  }

  async list(query: WriterListQuery) {
    const period = query.period ? this.oneOf(query.period, isPeriod, 'period') : null;
    const category = query.category ? this.oneOf(query.category, isCategory, 'category') : null;
    const letter = query.letter?.toUpperCase();
    if (letter !== undefined && !/^[A-Z#]$/.test(letter)) {
      throw new BadRequestException('letter must be A to Z or #');
    }
    const term = WritersService.cleanQuery(query.q);

    const everyone = await this.prisma.writer.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { sortName: 'asc' },
      select: {
        id: true,
        slug: true,
        name: true,
        sortName: true,
        birthYear: true,
        deathYear: true,
        birthLabel: true,
        deathLabel: true,
        nationality: true,
        occupation: true,
        intro: true,
        periods: true,
        categories: true,
        featured: true,
        publishedAt: true,
        images: {
          where: { isPrimary: true },
          select: IMAGE_SELECT,
        },
      },
    });

    const nationalityFilter = query.nationality?.trim().toLowerCase();
    let matches = everyone.filter((writer) => {
      if (period && !writer.periods.includes(period)) return false;
      if (category && !writer.categories.includes(category)) return false;
      if (nationalityFilter && writer.nationality.toLowerCase() !== nationalityFilter) return false;
      if (letter && directoryLetter(writer.sortName) !== letter) return false;
      if (query.featured === 'true' && !writer.featured) return false;
      if (term && !`${writer.name} ${writer.sortName}`.toLowerCase().includes(term.toLowerCase())) {
        return false;
      }
      return true;
    });
    if (query.recent === 'true') {
      matches = [...matches].sort(
        (a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0),
      );
    }

    return {
      total: matches.length,
      writers: matches
        .slice(0, MAX_LIST)
        .map(({ images, sortName: _sort, publishedAt: _at, ...writer }) => {
          const [main] = images;
          return {
            ...writer,
            portrait: main && imageIsPublic(main) ? this.publicImage(main) : null,
          };
        }),
      // What the filters can offer, from the published writers only.
      facets: {
        periods: LITERARY_PERIODS.map((value) => ({
          value,
          count: everyone.filter((w) => w.periods.includes(value)).length,
        })).filter((f) => f.count > 0),
        categories: WRITER_CATEGORIES.map((value) => ({
          value,
          count: everyone.filter((w) => w.categories.includes(value)).length,
        })).filter((f) => f.count > 0),
        nationalities: this.countBy(everyone.map((w) => w.nationality)),
        letters: this.countBy(everyone.map((w) => directoryLetter(w.sortName))),
      },
    };
  }

  /** A reader's suggestion. Always starts PENDING and touches no profile content. */
  async suggest(slug: string, input: WriterSuggestionInput): Promise<void> {
    if (input.robot) return; // pretend to succeed; store nothing
    const writer = await this.prisma.writer.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (!writer) throw new NotFoundException('Writer not found');
    let workId: string | null = null;
    if (input.workSlug) {
      const work = await this.prisma.writerWork.findFirst({
        where: { writerId: writer.id, slug: input.workSlug, status: 'PUBLISHED' },
        select: { id: true },
      });
      if (!work) throw new UnprocessableEntityException('That work is not part of this profile');
      workId = work.id;
    }
    await this.prisma.writerSuggestion.create({
      data: {
        writerId: writer.id,
        workId,
        sectionKey: input.sectionKey,
        message: input.message,
        contact: input.contact,
      },
    });
  }

  async detail(slug: string) {
    const writer = await this.prisma.writer.findFirst({
      where: { slug, status: 'PUBLISHED' },
      include: {
        sections: true,
        images: { orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }] },
        works: {
          where: { status: 'PUBLISHED' },
          orderBy: [{ sequence: 'asc' }, { title: 'asc' }],
          include: {
            book: {
              select: {
                id: true,
                publicationStatus: true,
                course: { select: { publicationStatus: true } },
              },
            },
          },
        },
        timeline: { orderBy: [{ sortYear: 'asc' }, { sequence: 'asc' }] },
        references: { orderBy: { sequence: 'asc' } },
        examQuestions: { orderBy: [{ type: 'asc' }, { sequence: 'asc' }] },
      },
    });
    if (!writer) throw new NotFoundException('Writer not found');

    const byKey = new Map(writer.sections.map((section) => [section.key, section]));
    const genreOrder: readonly string[] = WORK_GENRES;
    return {
      id: writer.id,
      slug: writer.slug,
      name: writer.name,
      fullName: writer.fullName,
      birthYear: writer.birthYear,
      deathYear: writer.deathYear,
      birthLabel: writer.birthLabel,
      deathLabel: writer.deathLabel,
      nationality: writer.nationality,
      occupation: writer.occupation,
      intro: writer.intro,
      periods: writer.periods,
      categories: writer.categories,
      sections: WRITER_SECTION_KEYS.flatMap((key) => {
        const section = byKey.get(key);
        if (!section?.text) return [];
        return [
          { key, html: section.html ? sanitiseHtml(section.html) : null, text: section.text },
        ];
      }),
      images: writer.images.filter(imageIsPublic).map((image) => this.publicImage(image)),
      works: [...writer.works]
        .sort(
          (a, b) =>
            genreOrder.indexOf(a.genre) - genreOrder.indexOf(b.genre) || a.sequence - b.sequence,
        )
        .map((work) => ({
          id: work.id,
          slug: work.slug,
          title: work.title,
          genre: work.genre,
          publicationInfo: work.publicationInfo,
          certainty: work.certainty,
          summary: work.summary,
          // linked only while the library page itself is public
          bookId:
            work.book?.publicationStatus === 'PUBLISHED' &&
            work.book.course.publicationStatus === 'PUBLISHED'
              ? work.book.id
              : null,
        })),
      timeline: writer.timeline.map((event) => ({
        id: event.id,
        yearLabel: event.yearLabel,
        text: event.text,
        certainty: event.certainty,
      })),
      references: writer.references.map((r) => ({ id: r.id, citation: r.citation, url: r.url })),
      examQuestions: writer.examQuestions.map((q) => ({
        id: q.id,
        type: q.type,
        question: q.question,
        answerNotes: q.answerNotes,
        // only a verified source may be called a previous examination question
        sourceVerified: q.sourceVerified,
        sourceNote: q.sourceVerified ? q.sourceNote : null,
      })),
    };
  }

  async work(writerSlug: string, workSlug: string) {
    const work = await this.prisma.writerWork.findFirst({
      where: {
        slug: workSlug,
        status: 'PUBLISHED',
        writer: { slug: writerSlug, status: 'PUBLISHED' },
      },
      include: {
        sections: true,
        writer: { select: { slug: true, name: true } },
        book: {
          select: {
            id: true,
            publicationStatus: true,
            course: { select: { publicationStatus: true } },
          },
        },
      },
    });
    if (!work) throw new NotFoundException('Work not found');
    const byKey = new Map(work.sections.map((section) => [section.key, section]));
    return {
      id: work.id,
      slug: work.slug,
      title: work.title,
      genre: work.genre,
      publicationInfo: work.publicationInfo,
      certainty: work.certainty,
      summary: work.summary,
      writer: work.writer,
      bookId:
        work.book?.publicationStatus === 'PUBLISHED' &&
        work.book.course.publicationStatus === 'PUBLISHED'
          ? work.book.id
          : null,
      sections: WORK_SECTION_KEYS.flatMap((key) => {
        const section = byKey.get(key);
        if (!section?.text) return [];
        return [
          { key, html: section.html ? sanitiseHtml(section.html) : null, text: section.text },
        ];
      }),
    };
  }

  // ---------------------------------------------------------------------------------------------

  private publicImage(image: Prisma.WriterImageGetPayload<{ select: typeof IMAGE_SELECT }>) {
    return {
      id: image.id,
      path: `/study-images/${image.imageId}`,
      role: image.role,
      sectionKey: image.sectionKey,
      inGallery: image.inGallery,
      isPrimary: image.isPrimary,
      caption: image.caption,
      explanation: image.explanation,
      connection: image.connection,
      altText: image.altText,
      sourceName: image.sourceName,
      sourceUrl: image.sourceUrl,
      creator: image.creator,
      licence: image.licence,
      licenceUrl: image.licenceUrl,
    };
  }

  private oneOf<T extends string>(value: string, guard: (v: unknown) => v is T, name: string): T {
    if (!guard(value)) throw new BadRequestException(`${name} is not valid`);
    return value;
  }

  private countBy(values: string[]) {
    const counts = new Map<string, number>();
    for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
    return [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([value, count]) => ({ value, count }));
  }
}

export type { LiteraryPeriod, WriterCategory };

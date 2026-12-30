import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from './database/prisma.service.js';
import { StudyService } from './study/study.service.js';

// Only clearly labelled TEST data.
function setup(total: number) {
  const row = {
    itemId: 'i1',
    text: 'TEST-WORD',
    note: 'TEST note',
    example: 'TEST example sentence.',
    item: {
      section: {
        id: 's1',
        bookId: 'b1',
        titleEn: 'Test Section',
        titleBn: null,
        book: { titleEn: 'Test Book', titleBn: null },
      },
    },
  };
  const prisma = {
    contentRevision: {
      count: vi.fn().mockResolvedValue(total),
      findMany: vi.fn().mockResolvedValue(total ? [row] : []),
      findFirst: vi.fn().mockResolvedValue({ text: 'TEST-MEANING' }),
    },
  };
  return { prisma, study: new StudyService(prisma as unknown as PrismaService) };
}

describe('word of the day', () => {
  it('is empty until a vocabulary entry is published', async () => {
    const { prisma, study } = setup(0);
    const result = await study.wordOfTheDay(new Date('2026-12-26T10:00:00Z'));
    expect(result.word).toBeNull();
    expect(prisma.contentRevision.findMany).not.toHaveBeenCalled();
  });

  it('only looks at published English vocabulary of public, unarchived units', async () => {
    const { prisma, study } = setup(5);
    await study.wordOfTheDay(new Date('2026-12-26T10:00:00Z'));
    expect(prisma.contentRevision.count.mock.calls[0]?.[0].where).toMatchObject({
      status: 'PUBLISHED',
      language: 'en',
      item: {
        kind: 'VOCABULARY',
        archivedAt: null,
        section: { publicationStatus: 'PUBLISHED' },
      },
    });
  });

  it('picks by day number, so the entry changes at midnight in Bangladesh and cycles', async () => {
    const { prisma, study } = setup(3);
    const skipAt = async (iso: string) => {
      prisma.contentRevision.findMany.mockClear();
      const result = await study.wordOfTheDay(new Date(iso));
      return { skip: prisma.contentRevision.findMany.mock.calls[0]?.[0].skip, date: result.date };
    };
    // 17:59 UTC is 23:59 in Dhaka; one minute later it is the next day there
    const before = await skipAt('2026-12-26T17:59:00Z');
    const after = await skipAt('2026-12-26T18:00:00Z');
    expect(before.date).toBe('2026-12-26');
    expect(after.date).toBe('2026-12-27');
    expect((before.skip + 1) % 3).toBe(after.skip);
    // the same day gives the same entry
    expect((await skipAt('2026-12-26T01:00:00Z')).skip).toBe(before.skip);
  });

  it('returns the word, its Bangla meaning and where it comes from', async () => {
    const { study } = setup(1);
    const { word } = await study.wordOfTheDay(new Date('2026-12-26T10:00:00Z'));
    expect(word).toMatchObject({
      word: 'TEST-WORD',
      meaningBn: 'TEST-MEANING',
      noteEn: 'TEST note',
      exampleEn: 'TEST example sentence.',
      bookId: 'b1',
      sectionId: 's1',
    });
  });
});

import { describe, expect, it } from 'vitest';
import {
  levelsIn,
  locateBook,
  moveItem,
  sectionState,
  startingHtml,
  universitiesFor,
  versionsFor,
  yearsFor,
} from '../src/lib/studioRules';
import type { CatalogSyllabus, StudioCatalog, StudioSection } from '../src/types/studio';

// Clearly labelled TEST data only.
const syllabus = (over: Partial<CatalogSyllabus> & { id: string }): CatalogSyllabus => ({
  versionLabel: 'TEST',
  isCurrent: true,
  level: 'HONOURS',
  university: { id: 'u1', nameEn: 'Test University' },
  program: { id: 'p1', nameEn: 'Test programme' },
  year: { id: 'y1', code: 'Y1', sequence: 1, nameEn: '1st Year', nameBn: null },
  session: { id: 's1', label: '2024-2025' },
  courses: [],
  ...over,
});

const catalog: StudioCatalog = {
  syllabuses: [
    syllabus({
      id: 'a',
      courses: [
        {
          id: 'c1',
          code: 'T-101',
          titleEn: 'Test subject',
          publicationStatus: 'PUBLISHED',
          books: [{ id: 'b1', titleEn: 'Test book', publicationStatus: 'PUBLISHED' }],
        },
      ],
    }),
    syllabus({
      id: 'b',
      year: { id: 'y2', code: 'Y2', sequence: 2, nameEn: '2nd Year', nameBn: null },
    }),
    syllabus({
      id: 'c',
      level: 'MASTERS',
      university: { id: 'u2', nameEn: 'Another University' },
      year: { id: 'y4', code: 'M', sequence: 1, nameEn: 'Final', nameBn: null },
    }),
    syllabus({
      id: 'd',
      isCurrent: false,
      year: { id: 'y1', code: 'Y1', sequence: 1, nameEn: '1st Year', nameBn: null },
    }),
  ],
};

describe('Studio selectors: Level → University → Year → Subject → Book', () => {
  it('lists only the levels, universities and years that exist, in order', () => {
    expect(levelsIn(catalog)).toEqual(['HONOURS', 'MASTERS']);
    expect(universitiesFor(catalog, 'HONOURS').map((o) => o.label)).toEqual(['Test University']);
    expect(universitiesFor(catalog, 'MASTERS').map((o) => o.label)).toEqual(['Another University']);
    expect(yearsFor(catalog, 'HONOURS', 'u1').map((o) => o.label)).toEqual([
      '1st Year',
      '2nd Year',
    ]);
  });

  it('puts the current syllabus version first when a year has several', () => {
    const versions = versionsFor(catalog, 'HONOURS', 'u1', 'y1');
    expect(versions.map((v) => v.id)).toEqual(['a', 'd']);
  });

  it('finds where a book sits so one link fills in every selector', () => {
    expect(locateBook(catalog, 'b1')).toEqual({
      level: 'HONOURS',
      universityId: 'u1',
      yearId: 'y1',
      syllabusId: 'a',
      courseId: 'c1',
    });
    expect(locateBook(catalog, 'missing')).toBeNull();
  });
});

describe('moveItem', () => {
  it('moves an entry and leaves the original list alone', () => {
    const list = ['a', 'b', 'c'];
    expect(moveItem(list, 0, 2)).toEqual(['b', 'c', 'a']);
    expect(list).toEqual(['a', 'b', 'c']);
  });
  it('ignores moves that go nowhere or off the list', () => {
    expect(moveItem(['a', 'b'], 1, 1)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    expect(moveItem(['a', 'b'], -1, 0)).toEqual(['a', 'b']);
  });
});

const rev = (html: string) => ({
  id: 'r',
  status: 'DRAFT' as const,
  versionNumber: 1,
  html,
  text: html,
  updatedAt: '2027-01-01T00:00:00.000Z',
  publishedAt: null,
});
const section = (over: Partial<StudioSection>): StudioSection => ({
  id: 's',
  sequence: 1,
  titleEn: 'Test section',
  titleBn: null,
  publicationStatus: 'DRAFT',
  updatedAt: '2027-01-01T00:00:00.000Z',
  itemId: 'i',
  languages: { en: { working: null, published: null }, bn: { working: null, published: null } },
  ...over,
});

describe('section state and starting text', () => {
  it('names where a section stands', () => {
    expect(sectionState(section({}))).toBe('empty');
    expect(
      sectionState(
        section({
          languages: {
            en: { working: rev('<p>x</p>'), published: null },
            bn: { working: null, published: null },
          },
        }),
      ),
    ).toBe('draft');
    const published = { ...rev('<p>x</p>'), status: 'PUBLISHED' as const };
    expect(
      sectionState(
        section({
          publicationStatus: 'PUBLISHED',
          languages: { en: { working: null, published }, bn: { working: null, published: null } },
        }),
      ),
    ).toBe('live');
    expect(
      sectionState(
        section({
          publicationStatus: 'PUBLISHED',
          languages: {
            en: { working: rev('<p>y</p>'), published },
            bn: { working: null, published: null },
          },
        }),
      ),
    ).toBe('changed');
    expect(
      sectionState(
        section({
          publicationStatus: 'DRAFT',
          languages: { en: { working: null, published }, bn: { working: null, published: null } },
        }),
      ),
    ).toBe('hidden');
  });

  it('starts an editor from the draft, else the published text, else empty', () => {
    const published = { ...rev('<p>live</p>'), status: 'PUBLISHED' as const };
    const both = section({
      languages: {
        en: { working: rev('<p>draft</p>'), published },
        bn: { working: null, published },
      },
    });
    expect(startingHtml(both, 'en')).toBe('<p>draft</p>');
    expect(startingHtml(both, 'bn')).toBe('<p>live</p>');
    expect(startingHtml(section({}), 'en')).toBe('');
  });
});

import { describe, expect, it } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import {
  parseExamQuestion,
  parseImage,
  parseSectionBody,
  parseTimelineEvent,
  parseWork,
  parseWriter,
  defaultSortName,
} from './writer-fields.js';
import { WritersService } from './writers.service.js';
import {
  WRITER_SECTION_KEYS,
  directoryLetter,
  imageIsPublic,
  missingImageFields,
  slugify,
} from './writer-rules.js';

const complete = {
  caption: 'TEST caption',
  altText: 'TEST alt text',
  sourceName: 'TEST source',
  licence: 'TEST licence',
  licenceVerified: true,
};

describe('names and addresses', () => {
  it('makes a plain web address from a name', () => {
    expect(slugify('William Shakespeare')).toBe('william-shakespeare');
    expect(slugify('  Brontë, Charlotte! ')).toBe('bronte-charlotte');
    expect(slugify('***')).toBe('');
  });

  it('files writers under a letter and sorts surname first by default', () => {
    expect(directoryLetter('Shakespeare, William')).toBe('S');
    expect(directoryLetter('Éliot, T. S.')).toBe('E');
    expect(directoryLetter('123')).toBe('#');
    expect(defaultSortName('William Shakespeare')).toBe('Shakespeare, William');
    expect(defaultSortName('Homer')).toBe('Homer');
  });

  it('has the 15 sections of the brief, in order', () => {
    expect(WRITER_SECTION_KEYS).toHaveLength(15);
    expect(WRITER_SECTION_KEYS[0]).toBe('introduction');
    expect(WRITER_SECTION_KEYS[14]).toBe('exam-notes');
  });
});

describe('when the public may see a picture', () => {
  it('needs caption, alt text, source, licence AND a verified licence', () => {
    expect(imageIsPublic(complete)).toBe(true);
    expect(missingImageFields({ ...complete, altText: null })).toEqual(['alt text']);
    expect(missingImageFields({ ...complete, licence: ' ' })).toEqual(['licence']);
    expect(missingImageFields({ ...complete, sourceName: null })).toEqual(['source']);
    expect(missingImageFields({ ...complete, licenceVerified: false })).toEqual(['licence check']);
    expect(imageIsPublic({ ...complete, licenceVerified: false })).toBe(false);
  });
});

describe('reading what the Owner sends', () => {
  it('creates a writer with sensible defaults', () => {
    const fields = parseWriter(
      {
        name: 'William Shakespeare',
        nationality: 'English',
        occupation: 'Playwright',
        intro: 'TEST',
      },
      true,
    );
    expect(fields).toMatchObject({
      slug: 'william-shakespeare',
      fullName: 'William Shakespeare',
      sortName: 'Shakespeare, William',
      periods: [],
      categories: [],
    });
  });

  it('refuses what only the server may decide', () => {
    for (const field of ['status', 'publishedAt', 'id', 'createdById', 'writerId']) {
      expect(() =>
        parseWriter(
          { name: 'A B', nationality: 'x', occupation: 'x', intro: 'x', [field]: 'x' },
          true,
        ),
      ).toThrow(BadRequestException);
    }
  });

  it('checks lists, years and addresses', () => {
    const base = { name: 'A B', nationality: 'x', occupation: 'x', intro: 'x' };
    expect(() => parseWriter({ ...base, periods: ['STONE_AGE'] }, true)).toThrow(/periods/);
    expect(() => parseWriter({ ...base, birthYear: 1564.5 }, true)).toThrow(/birthYear/);
    expect(() => parseWriter({ ...base, birthYear: 1616, deathYear: 1564 }, true)).toThrow(
      /deathYear/,
    );
    expect(() => parseWriter({ ...base, slug: 'Not A Slug' }, true)).toThrow(/slug/);
    expect(parseWriter({ ...base, periods: ['RENAISSANCE', 'RENAISSANCE'] }, true).periods).toEqual(
      ['RENAISSANCE'],
    );
    expect(() =>
      parseImage(
        { imageId: 'x', role: 'PORTRAIT', caption: 'c', sourceUrl: 'javascript:alert(1)' },
        true,
      ),
    ).toThrow(/web address/);
  });

  it('an update never empties a required field', () => {
    expect(() => parseWriter({ name: '  ' }, false)).toThrow(/name/);
    expect(() => parseWriter({ intro: null }, false)).toThrow(/intro/);
    expect(parseWriter({ featured: true }, false)).toEqual({ featured: true });
  });

  it('a picture: only a portrait can be the main one; its place must be a real section', () => {
    expect(() =>
      parseImage({ imageId: 'a', role: 'PLACE', isPrimary: true, caption: 'c' }, true),
    ).toThrow(/portrait/);
    expect(() =>
      parseImage({ imageId: 'a', role: 'PLACE', sectionKey: 'nope', caption: 'c' }, true),
    ).toThrow(/sectionKey/);
    expect(() => parseImage({ imageId: 'a' }, false)).toThrow(/cannot be swapped/);
  });

  it('works, timeline events and questions are checked', () => {
    expect(() => parseWork({ title: 'Hamlet', genre: 'SONNET' }, true)).toThrow(/genre/);
    expect(parseWork({ title: "A Midsummer Night's Dream", genre: 'COMEDY' }, true).slug).toBe(
      'a-midsummer-night-s-dream',
    );
    expect(() => parseTimelineEvent({ yearLabel: '1564', text: 'x' }, true)).toThrow(/sortYear/);
    expect(() => parseExamQuestion({ type: 'ESSAY', question: 'q' }, true)).toThrow(/type/);
  });

  it('cleans a section: scripts go, text stays, empty content clears it', () => {
    const cleaned = parseSectionBody({
      html: '<p>Hello <script>alert(1)</script><b>world</b></p>',
    });
    expect(cleaned.html).not.toContain('script');
    expect(cleaned.text).toBe('Hello world');
    expect(parseSectionBody({ html: '<p> </p>' })).toEqual({ html: null, text: null });
    expect(() => parseSectionBody({ html: 5 })).toThrow(/html/);
  });
});

describe('search term', () => {
  it('is plain text of at least two letters', () => {
    expect(WritersService.cleanQuery(' sh%ake_ ')).toBe('sh ake');
    expect(WritersService.cleanQuery('a')).toBeNull();
    expect(WritersService.cleanQuery(undefined)).toBeNull();
  });
});

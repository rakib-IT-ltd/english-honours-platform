import { describe, expect, it } from 'vitest';
import {
  PUBLIC_ITEM,
  PUBLIC_ITEM_SELECT,
  shapePublicItem,
  type PublicItemRow,
} from './public-items.js';

/** Only test data. */
const base: PublicItemRow = {
  id: 'item-1',
  sectionId: 's1',
  kind: 'QUOTATION',
  sequence: 1,
  supportsItemId: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-02T00:00:00Z'),
  revisions: [],
};

describe('public study units', () => {
  it('only ever selects PUBLISHED revisions and never archived units', () => {
    expect(PUBLIC_ITEM).toEqual({ archivedAt: null, revisions: { some: { status: 'PUBLISHED' } } });
    expect(PUBLIC_ITEM_SELECT.revisions.where).toEqual({ status: 'PUBLISHED' });
  });

  it('keeps the flat fields the website uses, one per language', () => {
    const item = shapePublicItem({
      ...base,
      revisions: [
        { language: 'en', text: 'A quotation', note: null, versionNumber: 3, publishedAt: null },
        { language: 'bn', text: null, note: 'Bangla meaning', versionNumber: 1, publishedAt: null },
      ],
    });
    expect(item).toMatchObject({
      id: 'item-1',
      textEn: 'A quotation',
      noteEn: null,
      textBn: null,
      noteBn: 'Bangla meaning',
    });
    expect(item).not.toHaveProperty('revisions');
  });

  it('carries each language with its version, and null for a language not published yet', () => {
    const item = shapePublicItem({
      ...base,
      revisions: [
        {
          language: 'en',
          text: 'Only English so far',
          note: null,
          versionNumber: 2,
          publishedAt: new Date('2026-03-04T05:06:07Z'),
        },
      ],
    });
    expect(item.languages.en).toEqual({
      text: 'Only English so far',
      html: null,
      note: null,
      example: null,
      version: 2,
      publishedAt: '2026-03-04T05:06:07.000Z',
    });
    expect(item.languages.bn).toBeNull();
    expect(item.textBn).toBeNull();
  });

  it('reports an unrecorded publication date as null, never a made-up one', () => {
    const item = shapePublicItem({
      ...base,
      revisions: [{ language: 'en', text: 'Old', note: null, versionNumber: 1, publishedAt: null }],
    });
    expect(item.languages.en?.publishedAt).toBeNull();
  });
});

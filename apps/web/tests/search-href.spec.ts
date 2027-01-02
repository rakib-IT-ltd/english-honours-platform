import { describe, expect, it } from 'vitest';
import { itemHref } from '../src/components/search/SearchView';

describe('search links', () => {
  it('opens a Studio section itself, not the student’s own notes tab', () => {
    const href = itemHref({
      itemId: 'i',
      kind: 'NOTES',
      language: 'en',
      field: 'text',
      snippet: 'Test',
      sectionId: 's9',
      sectionTitleEn: 'Test',
      sectionTitleBn: null,
      isQuestionBank: false,
      bookId: 'b1',
      bookTitleEn: 'Test',
      bookTitleBn: null,
    } as Parameters<typeof itemHref>[0]);
    expect(href).not.toContain('notes');
    expect(href).toContain('section=s9');
  });
});

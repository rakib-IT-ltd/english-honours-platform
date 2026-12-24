import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AdminSection, StructureBook } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getStructureBook: vi.fn(),
  addSection: vi.fn(),
  getSection: vi.fn(),
  saveDraft: vi.fn(),
  createUnit: vi.fn(),
  act: vi.fn(),
  decide: vi.fn(),
}));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});
vi.mock('../src/components/admin/RichTextEditor', () => ({
  RichTextEditor: ({
    id,
    label,
    onChange,
  }: {
    id: string;
    label: string;
    onChange: (html: string) => void;
  }) => (
    <textarea id={id} aria-label={label} onChange={(e) => onChange(`<p>${e.target.value}</p>`)} />
  ),
}));

import { OwnerResourceSections } from '../src/components/study/OwnerResourceSections';
import { AppProviders } from '../src/components/providers/AppProviders';

// Clearly labelled TEST data only: not real academic material.
const sectionRow = (id: string, sequence: number, status: 'DRAFT' | 'PUBLISHED' = 'DRAFT') => ({
  id,
  sequence,
  titleEn: `Section ${sequence}`,
  titleBn: null,
  subtitleEn: null,
  subtitleBn: null,
  publicationStatus: status,
  isSample: false,
  updatedAt: '2026-01-01T00:00:00.000Z',
  unitCount: 0,
});
const book = (sections: StructureBook['sections']): StructureBook => ({
  id: 'b1',
  courseId: 'c1',
  titleEn: 'Test book',
  titleBn: null,
  author: null,
  publisher: null,
  edition: null,
  publicationYear: null,
  description: null,
  genre: null,
  publicationStatus: 'PUBLISHED',
  updatedAt: '2026-01-01T00:00:00.000Z',
  course: { id: 'c1', code: 'T-101', titleEn: 'Test course', publicationStatus: 'PUBLISHED' },
  sections,
});
const adminSection = (id: string): AdminSection => ({
  id,
  bookId: 'b1',
  sequence: 1,
  titleEn: 'Section 1',
  titleBn: null,
  publicationStatus: 'DRAFT',
  contentUpdatedAt: null,
  units: [],
});

beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()));
afterEach(cleanup);

const show = (published = []) =>
  render(
    <AppProviders>
      <OwnerResourceSections
        bookId="b1"
        kind="ORIGINAL_TEXT"
        published={published}
        onChanged={vi.fn()}
      />
    </AppProviders>,
  );

describe('one resource as the Owner sees it', () => {
  it('shows an Add section button even when the book has no sections', async () => {
    api.getStructureBook.mockResolvedValue(book([]));
    show();
    expect(await screen.findByText(/No sections yet/)).toBeTruthy();
    expect(screen.getByRole('button', { name: '+ Add section' })).toBeTruthy();
  });

  it('adds "Section 1" and opens its editor straight away', async () => {
    api.getStructureBook
      .mockResolvedValueOnce(book([]))
      .mockResolvedValue(book([sectionRow('s1', 1)]));
    api.addSection.mockResolvedValue({ id: 's1' });
    api.getSection.mockResolvedValue(adminSection('s1'));
    show();
    fireEvent.click(await screen.findByRole('button', { name: '+ Add section' }));
    await waitFor(() =>
      expect(api.addSection).toHaveBeenCalledWith('b1', { titleEn: 'Section 1' }),
    );
    expect(await screen.findByRole('button', { name: 'Save and publish' })).toBeTruthy();
  });

  it('lists every section with a place to add text', async () => {
    api.getStructureBook.mockResolvedValue(book([sectionRow('s1', 1), sectionRow('s2', 2)]));
    show();
    expect((await screen.findAllByRole('button', { name: 'Add text' })).length).toBe(2);
    expect(screen.getByText('Section 2')).toBeTruthy();
  });

  it('opens the editor for the chosen section only', async () => {
    api.getStructureBook.mockResolvedValue(book([sectionRow('s1', 1), sectionRow('s2', 2)]));
    api.getSection.mockResolvedValue(adminSection('s2'));
    show();
    const buttons = await screen.findAllByRole('button', { name: 'Add text' });
    fireEvent.click(buttons[1] as HTMLElement);
    expect(await screen.findByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(api.getSection).toHaveBeenCalledWith('s2');
  });
});

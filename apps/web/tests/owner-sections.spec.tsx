import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { StructureBook } from '../src/types/admin';

const api = vi.hoisted(() => ({ getStructureBook: vi.fn(), addSection: vi.fn() }));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});

import { OwnerSectionList } from '../src/components/study/OwnerSectionList';

// Clearly labelled TEST data only: not real academic material.
const book = (over: Partial<StructureBook>): StructureBook => ({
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
  publicationStatus: 'DRAFT',
  updatedAt: '2026-01-01T00:00:00.000Z',
  course: { id: 'c1', code: 'T-101', titleEn: 'Test course', publicationStatus: 'PUBLISHED' },
  sections: [],
  ...over,
});

beforeEach(() => Object.values(api).forEach((mock) => mock.mockReset()));
afterEach(cleanup);

describe('the Owner section list on the study pages', () => {
  it('works for a book with no sections yet, and says students cannot see it', async () => {
    api.getStructureBook.mockResolvedValue(book({}));
    render(<OwnerSectionList bookId="b1" />);
    expect(await screen.findByText(/No sections yet/)).toBeTruthy();
    expect(screen.getByText(/Students cannot see this book yet/)).toBeTruthy();
  });

  it('lists draft sections with a link that opens them for editing', async () => {
    api.getStructureBook.mockResolvedValue(
      book({
        publicationStatus: 'PUBLISHED',
        sections: [
          {
            id: 's1',
            sequence: 1,
            titleEn: 'Test section one',
            titleBn: null,
            subtitleEn: null,
            subtitleBn: null,
            publicationStatus: 'DRAFT',
            isSample: false,
            updatedAt: '2026-01-01T00:00:00.000Z',
            unitCount: 0,
          },
        ],
      }),
    );
    render(<OwnerSectionList bookId="b1" view="summary" />);
    const link = await screen.findByRole('link', { name: /Test section one/ });
    expect(link.getAttribute('href')).toBe('/study/read?book=b1&section=s1&view=summary');
    expect(screen.getByText(/Draft \(hidden from students\)/)).toBeTruthy();
  });

  it('adds a section as a private draft', async () => {
    api.getStructureBook.mockResolvedValue(book({}));
    api.addSection.mockResolvedValue({ id: 's2' });
    render(<OwnerSectionList bookId="b1" />);
    fireEvent.change(await screen.findByLabelText('English title'), {
      target: { value: 'Test new section' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add as a private draft' }));
    await waitFor(() =>
      expect(api.addSection).toHaveBeenCalledWith('b1', { titleEn: 'Test new section' }),
    );
  });
});

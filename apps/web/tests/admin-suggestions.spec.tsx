import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { SuggestionPage } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getSuggestions: vi.fn(),
  getSuggestionFilters: vi.fn(),
  decideSuggestion: vi.fn(),
}));
const auth = vi.hoisted(() => ({ role: 'OWNER' as 'OWNER' | 'EDITOR' }));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});
vi.mock('../src/components/admin/AdminGate', () => ({
  AdminGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../src/components/providers/AppProviders', () => ({
  useAuth: () => ({ me: { role: auth.role } }),
}));

import { SuggestionInbox } from '../src/components/admin/SuggestionInbox';

// Clearly labelled TEST data only.
const page = (status: 'PENDING' | 'ACCEPTED' = 'PENDING'): SuggestionPage => ({
  items: [
    {
      id: 'g1',
      message: 'There is a typing mistake in the third line.',
      contact: null,
      kind: 'SUMMARY',
      status,
      reviewNote: null,
      reviewedAt: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      level: { id: 'l1', nameEn: 'Test Year', nameBn: null },
      course: { id: 'c1', code: 'T-101', titleEn: 'Test Subject', titleBn: null },
      book: { id: 'b1', titleEn: 'Test Book', titleBn: null },
      section: { id: 's1', sequence: 1, titleEn: 'Test Section', titleBn: null },
    },
  ],
  total: 1,
  pageSize: 25,
  page: 1,
  statusCounts: { PENDING: 1, ACCEPTED: 0, REJECTED: 0, IMPLEMENTED: 0 },
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  auth.role = 'OWNER';
  api.getSuggestions.mockResolvedValue(page());
  api.getSuggestionFilters.mockResolvedValue({
    levels: [{ id: 'l1', nameEn: 'Test Year', nameBn: null }],
    courses: [{ id: 'c1', levelId: 'l1', code: 'T-101', titleEn: 'Test Subject', titleBn: null }],
    books: [{ id: 'b1', courseId: 'c1', titleEn: 'Test Book', titleBn: null }],
    sections: [{ id: 's1', bookId: 'b1', sequence: 1, titleEn: 'Test Section', titleBn: null }],
  });
  api.decideSuggestion.mockResolvedValue(page('ACCEPTED').items[0]);
});
afterEach(cleanup);

describe('the suggestion inbox', () => {
  it('shows pending suggestions with their place and counts, and filters through the server', async () => {
    render(<SuggestionInbox />);
    await screen.findByText('There is a typing mistake in the third line.');
    expect(screen.getByText(/Test Year · T-101 Test Subject · Summary/)).toBeTruthy();
    expect(api.getSuggestions).toHaveBeenLastCalledWith({ status: 'PENDING' });
    expect(screen.getByRole('tab', { name: 'Pending (1)' })).toBeTruthy();
    fireEvent.change(await screen.findByLabelText('Book'), { target: { value: 'b1' } });
    await waitFor(() =>
      expect(api.getSuggestions).toHaveBeenLastCalledWith({
        status: 'PENDING',
        bookId: 'b1',
        page: 1,
      }),
    );
  });

  it('the Owner sets the status by hand, with a private note', async () => {
    render(<SuggestionInbox />);
    await screen.findByText('There is a typing mistake in the third line.');
    fireEvent.change(screen.getByLabelText('Private note (only you see it)'), {
      target: { value: 'Good catch' },
    });
    expect(screen.getByText(/Accepting does not change any study material/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accepted' }));
    await waitFor(() =>
      expect(api.decideSuggestion).toHaveBeenCalledWith('g1', 'ACCEPTED', 'Good catch'),
    );
  });

  it('an editor never sees the inbox', async () => {
    auth.role = 'EDITOR';
    render(<SuggestionInbox />);
    expect(await screen.findByText('Only the Owner can read the suggestions.')).toBeTruthy();
    expect(api.getSuggestions).not.toHaveBeenCalled();
  });
});

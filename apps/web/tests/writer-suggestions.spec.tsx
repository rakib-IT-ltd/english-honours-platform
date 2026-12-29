import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { WriterSuggestionPage } from '../src/types/admin';

const api = vi.hoisted(() => ({ getWriterSuggestions: vi.fn(), decideWriterSuggestion: vi.fn() }));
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

import { WriterSuggestionInbox } from '../src/components/admin/WriterSuggestionInbox';
import { WriterSuggest } from '../src/components/writers/WriterSuggest';

// Clearly labelled TEST data only.
const page = (status: 'PENDING' | 'ACCEPTED' = 'PENDING'): WriterSuggestionPage => ({
  items: [
    {
      id: 'g1',
      message: 'TEST: the birth year looks wrong.',
      contact: 'reader@example.test',
      sectionKey: 'introduction',
      status,
      reviewNote: null,
      reviewedAt: null,
      createdAt: '2026-01-01T10:00:00.000Z',
      writer: { id: 'w1', slug: 'test-writer', name: 'Test Writer' },
      work: { id: 'k1', slug: 'test-work', title: 'Test Work' },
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
  api.getWriterSuggestions.mockResolvedValue(page());
  api.decideWriterSuggestion.mockResolvedValue(page('ACCEPTED').items[0]);
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('the writer suggestion inbox', () => {
  it('shows pending suggestions with their writer, work and counts', async () => {
    render(<WriterSuggestionInbox />);
    await screen.findByText('TEST: the birth year looks wrong.');
    expect(screen.getByText('Test Writer')).toBeTruthy();
    expect(screen.getByText('Test Work')).toBeTruthy();
    expect(api.getWriterSuggestions).toHaveBeenLastCalledWith('PENDING', 1);
    expect(screen.getByRole('tab', { name: 'Pending (1)' })).toBeTruthy();
  });

  it('records a decision with the private note', async () => {
    render(<WriterSuggestionInbox />);
    await screen.findByText('TEST: the birth year looks wrong.');
    fireEvent.change(screen.getByLabelText(/Private note/), { target: { value: 'checked' } });
    fireEvent.click(screen.getByRole('button', { name: 'Accepted' }));
    await waitFor(() =>
      expect(api.decideWriterSuggestion).toHaveBeenCalledWith('g1', 'ACCEPTED', 'checked'),
    );
  });

  it('refuses anyone but the Owner', () => {
    auth.role = 'EDITOR';
    render(<WriterSuggestionInbox />);
    expect(screen.getByText(/Only the Owner/)).toBeTruthy();
    expect(api.getWriterSuggestions).not.toHaveBeenCalled();
  });
});

describe('the reader form', () => {
  it('sends the note to the writer, with the work and part, then says thanks', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 201 });
    vi.stubGlobal('fetch', fetchMock);
    render(<WriterSuggest writerSlug="test-writer" workSlug="test-work" />);
    fireEvent.change(screen.getByLabelText(/Which part/), { target: { value: 'introduction' } });
    fireEvent.change(screen.getByLabelText(/What should be corrected/), {
      target: { value: 'TEST: please check the date.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText(/Thank you/);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/writers/test-writer/suggestions');
    expect(JSON.parse(init.body as string)).toEqual({
      message: 'TEST: please check the date.',
      sectionKey: 'introduction',
      workSlug: 'test-work',
      website: '',
    });
  });

  it('refuses a too-short note and explains a flood limit', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 429 });
    vi.stubGlobal('fetch', fetchMock);
    render(<WriterSuggest writerSlug="test-writer" />);
    const box = screen.getByLabelText(/What should be corrected/);
    fireEvent.change(box, { target: { value: 'no' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: 'A proper note here.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText(/several already/);
  });
});

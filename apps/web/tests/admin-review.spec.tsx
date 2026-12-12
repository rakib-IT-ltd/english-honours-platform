import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { RevisionDetail } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getRevision: vi.fn(),
  compareRevision: vi.fn(),
  decide: vi.fn(),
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
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('id=r1'),
}));

import { ReviewScreen } from '../src/components/admin/ReviewScreen';

// Clearly labelled TEST data only: not real academic material.
const detail = (over: Partial<RevisionDetail> = {}): RevisionDetail => ({
  id: 'r1',
  itemId: 'u1',
  sectionId: 's1',
  kind: 'SUMMARY',
  language: 'en',
  versionNumber: 2,
  status: 'SUBMITTED',
  text: 'The slow brown fox',
  note: null,
  origin: 'HUMAN',
  authorId: 'a',
  lastEditedById: 'a',
  reviewComment: null,
  reviewerName: null,
  submittedAt: '2026-01-02T00:00:00.000Z',
  publishedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  events: [],
  ...over,
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  auth.role = 'OWNER';
  api.compareRevision.mockImplementation(async () => ({
    from: detail(),
    to: {
      ...detail(),
      id: 'r0',
      versionNumber: 1,
      status: 'PUBLISHED',
      text: 'The quick brown fox',
    },
  }));
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const names = () => screen.queryAllByRole('button').map((button) => button.textContent);

describe('the Owner review screen', () => {
  it('marks added and removed words against the live version', async () => {
    api.getRevision.mockResolvedValue(detail());
    render(<ReviewScreen />);
    await screen.findByText(/Compare with/);
    await waitFor(() =>
      expect(document.querySelector('.admin-diff del')?.textContent).toContain('quick'),
    );
    expect(document.querySelector('.admin-diff ins')?.textContent).toContain('slow');
  });

  it('approve and publish asks first, then sends exactly that action', async () => {
    api.getRevision.mockResolvedValue(detail());
    api.decide.mockResolvedValue(detail({ status: 'PUBLISHED' }));
    render(<ReviewScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve and publish' }));
    await waitFor(() => expect(api.decide).toHaveBeenCalledWith('r1', 'approve-and-publish', null));
    expect(window.confirm).toHaveBeenCalled();
  });

  it('does nothing when the Owner declines the confirmation', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    api.getRevision.mockResolvedValue(detail());
    render(<ReviewScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve and publish' }));
    expect(api.decide).not.toHaveBeenCalled();
  });

  it('will not send back without a reason, and sends the reason when there is one', async () => {
    api.getRevision.mockResolvedValue(detail());
    api.decide.mockResolvedValue(detail({ status: 'REJECTED' }));
    render(<ReviewScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Send back' }));
    expect((await screen.findByRole('alert')).textContent).toContain('reason');
    expect(api.decide).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/Comment/), { target: { value: 'Add the date' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send back' }));
    await waitFor(() => expect(api.decide).toHaveBeenCalledWith('r1', 'reject', 'Add the date'));
  });

  it('shows the server explanation when the decision is refused', async () => {
    const { AdminApiError } = await import('../src/lib/adminApi');
    api.getRevision.mockResolvedValue(detail());
    api.decide.mockRejectedValue(new AdminApiError(409, 'Changed in the meantime'));
    render(<ReviewScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Approve only' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Changed in the meantime');
  });

  it('offers only the decisions that fit the status', async () => {
    api.getRevision.mockResolvedValue(detail({ status: 'APPROVED' }));
    const first = render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Publish' });
    expect(names()).not.toContain('Approve and publish');
    first.unmount();

    api.getRevision.mockResolvedValue(
      detail({ status: 'PUBLISHED', publishedAt: '2026-01-03T00:00:00.000Z' }),
    );
    const second = render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Take offline' });
    expect(names()).not.toContain('Publish');
    second.unmount();

    api.getRevision.mockResolvedValue(
      detail({ status: 'SUPERSEDED', publishedAt: '2026-01-03T00:00:00.000Z' }),
    );
    const third = render(<ReviewScreen />);
    await screen.findByRole('button', { name: 'Restore this version' });
    third.unmount();

    // a discarded draft was never live, so it cannot be restored
    api.getRevision.mockResolvedValue(detail({ status: 'WITHDRAWN', publishedAt: null }));
    render(<ReviewScreen />);
    await screen.findByText(/No decision is needed/);
    expect(names()).not.toContain('Restore this version');
  });

  it('is closed to an editor', () => {
    auth.role = 'EDITOR';
    render(<ReviewScreen />);
    expect(screen.getByText(/Only the Owner/)).toBeTruthy();
    expect(api.getRevision).not.toHaveBeenCalled();
  });
});

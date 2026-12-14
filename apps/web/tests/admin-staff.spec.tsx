import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { hasScope, toggleScope } from '../src/lib/scopeChoice';
import type { StaffMember } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getStaff: vi.fn(),
  getStaffOptions: vi.fn(),
  inviteEditor: vi.fn(),
  changeScopes: vi.fn(),
  staffAction: vi.fn(),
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

import { StaffScreen } from '../src/components/admin/StaffScreen';

describe('choosing places for an editor', () => {
  it('a whole course replaces its single books, and unticking removes only that place', () => {
    let chosen = toggleScope([], { courseId: 'c1', bookId: 'b1' }, true);
    chosen = toggleScope(chosen, { courseId: 'c1', bookId: 'b2' }, true);
    expect(chosen).toHaveLength(2);
    chosen = toggleScope(chosen, { courseId: 'c1', bookId: null }, true);
    expect(chosen).toEqual([{ courseId: 'c1', bookId: null }]);
    expect(hasScope(chosen, { courseId: 'c1', bookId: null })).toBe(true);
    chosen = toggleScope(chosen, { courseId: 'c1', bookId: null }, false);
    expect(chosen).toEqual([]);
  });
});

// Clearly labelled TEST data only.
const member = (over: Partial<StaffMember>): StaffMember => ({
  id: 'g1',
  email: 'editor@example.test',
  displayName: null,
  status: 'ACTIVE',
  createdAt: '2026-01-01T00:00:00.000Z',
  acceptedAt: '2026-01-02T00:00:00.000Z',
  revokedAt: null,
  scopes: [
    {
      courseId: 'c1',
      courseCode: 'T-101',
      courseTitle: 'Test course',
      bookId: null,
      bookTitle: null,
    },
  ],
  ...over,
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  auth.role = 'OWNER';
  api.getStaffOptions.mockResolvedValue({
    courses: [
      {
        id: 'c1',
        code: 'T-101',
        titleEn: 'Test course',
        books: [{ id: 'b1', titleEn: 'Test book' }],
      },
    ],
  });
  api.getStaff.mockResolvedValue([member({})]);
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the editorial team screen', () => {
  it('lists people with their status and what they may edit', async () => {
    api.getStaff.mockResolvedValue([
      member({}),
      member({ id: 'g2', email: 'new@example.test', status: 'PENDING', acceptedAt: null }),
    ]);
    render(<StaffScreen />);
    expect(await screen.findByText('Active')).toBeTruthy();
    expect(screen.getByText('Invited, has not signed in yet')).toBeTruthy();
    expect(screen.getAllByText(/T-101 \(whole course\)/).length).toBeGreaterThan(0);
  });

  it('will not invite without choosing a place, then sends the address and places', async () => {
    api.inviteEditor.mockResolvedValue({ id: 'g3', email: 'prof@example.test', status: 'PENDING' });
    render(<StaffScreen />);
    fireEvent.click(await screen.findByText('Invite an editor'));
    fireEvent.change(screen.getByLabelText('E-mail address'), {
      target: { value: ' prof@example.test ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    expect((await screen.findByRole('alert')).textContent).toContain('at least one');
    expect(api.inviteEditor).not.toHaveBeenCalled();

    fireEvent.click(screen.getAllByText(/T-101 — Test course/)[0]!);
    fireEvent.click(screen.getAllByLabelText(/Whole course/)[0]!);
    fireEvent.click(screen.getByRole('button', { name: 'Send invitation' }));
    await waitFor(() =>
      expect(api.inviteEditor).toHaveBeenCalledWith('prof@example.test', [
        { courseId: 'c1', bookId: null },
      ]),
    );
  });

  it('removing an editor asks first and calls revoke', async () => {
    api.staffAction.mockResolvedValue({});
    render(<StaffScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Remove editor' }));
    await waitFor(() => expect(api.staffAction).toHaveBeenCalledWith('g1', 'revoke'));
    expect(window.confirm).toHaveBeenCalled();
  });

  it('shows the switch-back-on button for a switched-off account and the server error text', async () => {
    const { AdminApiError } = await import('../src/lib/adminApi');
    api.getStaff.mockResolvedValue([member({ status: 'DISABLED' })]);
    api.staffAction.mockRejectedValue(new AdminApiError(409, 'Not disabled'));
    render(<StaffScreen />);
    fireEvent.click(await screen.findByRole('button', { name: 'Switch account back on' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Not disabled');
    expect(screen.queryByRole('button', { name: 'Switch account off' })).toBeNull();
  });

  it('is closed to an editor', () => {
    auth.role = 'EDITOR';
    render(<StaffScreen />);
    expect(screen.getByText(/Only the Owner/)).toBeTruthy();
    expect(api.getStaff).not.toHaveBeenCalled();
  });
});

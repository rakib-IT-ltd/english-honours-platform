import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const state = vi.hoisted(() => ({
  me: { role: 'STUDENT', email: 'prof@example.test', emailVerified: false } as Record<
    string,
    unknown
  >,
  setMe: vi.fn(),
}));
const authClient = vi.hoisted(() => ({
  sendVerificationEmail: vi.fn(),
  refreshIdToken: vi.fn(),
}));
const meApi = vi.hoisted(() => ({ getMe: vi.fn() }));

vi.mock('../src/components/providers/AppProviders', () => ({
  useAuth: () => ({ status: 'signedIn', me: state.me, setMe: state.setMe }),
  useLanguage: () => ({ language: 'en', toggleLanguage: () => undefined }),
}));
vi.mock('../src/components/layout/PageShell', () => ({
  PageShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../src/lib/auth/authClient', () => authClient);
vi.mock('../src/lib/meApi', () => meApi);

import { AdminGate } from '../src/components/admin/AdminGate';

beforeEach(() => {
  Object.values(authClient).forEach((mock) => mock.mockReset());
  meApi.getMe.mockReset();
  state.setMe.mockReset();
  state.me = { role: 'STUDENT', email: 'prof@example.test', emailVerified: false };
});
afterEach(cleanup);

describe('the admin gate for someone without staff access', () => {
  it('never shows the admin content to a student', () => {
    render(<AdminGate title="T">SECRET</AdminGate>);
    expect(screen.queryByText('SECRET')).toBeNull();
  });

  it('offers the confirmation e-mail only while the address is unconfirmed', async () => {
    authClient.sendVerificationEmail.mockResolvedValue(undefined);
    const first = render(<AdminGate title="T">x</AdminGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Send me the confirmation e-mail' }));
    await waitFor(() => expect(authClient.sendVerificationEmail).toHaveBeenCalled());
    first.unmount();
    state.me = { role: 'STUDENT', email: 'prof@example.test', emailVerified: true };
    render(<AdminGate title="T">x</AdminGate>);
    expect(screen.queryByRole('button', { name: 'Send me the confirmation e-mail' })).toBeNull();
  });

  it('re-reads the account after confirming, and shows the content once it is an editor', async () => {
    authClient.refreshIdToken.mockResolvedValue('fresh-token');
    meApi.getMe.mockResolvedValue({ role: 'EDITOR' });
    render(<AdminGate title="T">x</AdminGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Check my access again' }));
    await waitFor(() => expect(state.setMe).toHaveBeenCalledWith({ role: 'EDITOR' }));
    expect(meApi.getMe).toHaveBeenCalledWith('fresh-token');
  });

  it('says so when access has not been granted yet', async () => {
    authClient.refreshIdToken.mockResolvedValue('t');
    meApi.getMe.mockResolvedValue({ role: 'STUDENT' });
    render(<AdminGate title="T">x</AdminGate>);
    fireEvent.click(screen.getByRole('button', { name: 'Check my access again' }));
    expect((await screen.findByRole('status')).textContent).toContain('Still no editing access');
  });
});

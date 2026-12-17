import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const auth = vi.hoisted(() => ({
  signInWithGoogle: vi.fn(),
  signInWithEmail: vi.fn(),
  signUpWithEmail: vi.fn(),
  configured: true,
}));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: nav.push }) }));
vi.mock('next/link', () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock('../src/components/layout/PageShell', () => ({
  PageShell: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../src/lib/auth/authClient', async () => {
  const real = await vi.importActual<typeof import('../src/lib/auth/authClient')>(
    '../src/lib/auth/authClient',
  );
  return {
    ...real,
    isAuthConfigured: () => auth.configured,
    subscribeToAuth: (callback: (user: null) => void) => {
      callback(null);
      return () => undefined;
    },
    getIdToken: () => Promise.resolve(null),
    signInWithGoogle: auth.signInWithGoogle,
    signInWithEmail: auth.signInWithEmail,
    signUpWithEmail: auth.signUpWithEmail,
  };
});

import { AuthForm } from '../src/components/auth/AuthForm';
import { authErrorKind } from '../src/lib/auth/authClient';
import { AppProviders } from '../src/components/providers/AppProviders';

const show = (mode: 'login' | 'register') =>
  render(
    <AppProviders>
      <AuthForm mode={mode} />
    </AppProviders>,
  );

beforeEach(() => {
  auth.configured = true;
  auth.signInWithGoogle.mockReset();
  nav.push.mockReset();
});
afterEach(cleanup);

describe('Google sign-in', () => {
  it('sends a first-time Google account to choose its university and level', async () => {
    auth.signInWithGoogle.mockResolvedValue({ isNewUser: true });
    show('login');
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/profile'));
  });

  it('sends a returning Google account home', async () => {
    auth.signInWithGoogle.mockResolvedValue({ isNewUser: false });
    show('register');
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/'));
  });

  it('shows a clear message, and lets the person try again, when it fails', async () => {
    auth.signInWithGoogle.mockRejectedValue({ code: 'auth/popup-closed-by-user' });
    show('login');
    const button = screen.getByRole('button', {
      name: /Continue with Google/,
    }) as HTMLButtonElement;
    fireEvent.click(button);
    expect((await screen.findByRole('alert')).textContent).toMatch(/cancelled/);
    expect(button.disabled).toBe(false);
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('explains when the e-mail already belongs to a password account', async () => {
    auth.signInWithGoogle.mockRejectedValue({
      code: 'auth/account-exists-with-different-credential',
    });
    show('login');
    fireEvent.click(screen.getByRole('button', { name: /Continue with Google/ }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/password/);
  });

  it('is not offered when sign-in is not configured, and the e-mail form still works', async () => {
    show('login');
    expect(screen.getByLabelText(/e-?mail/i)).toBeTruthy();
    cleanup();
    auth.configured = false;
    show('login');
    expect(screen.queryByRole('button', { name: /Continue with Google/ })).toBeNull();
  });

  it('maps Firebase codes to messages', () => {
    expect(authErrorKind({ code: 'auth/popup-blocked' })).toBe('popupBlocked');
    expect(authErrorKind({ code: 'auth/cancelled-popup-request' })).toBe('cancelled');
    expect(authErrorKind({ code: 'auth/invalid-credential' })).toBe('invalidCredentials');
  });
});

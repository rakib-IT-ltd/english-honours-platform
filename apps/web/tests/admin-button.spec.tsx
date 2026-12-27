import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { SiteHeader } from '../src/components/layout/SiteHeader';
import type { SignedInUser } from '../src/lib/auth/authClient';

vi.mock('../src/lib/auth/authClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/auth/authClient')>();
  return {
    ...actual,
    isAuthConfigured: () => true,
    subscribeToAuth: (callback: (user: SignedInUser | null) => void) => {
      callback({ email: 'a@x.test', displayName: 'Test Person' } as SignedInUser);
      return () => undefined;
    },
    getIdToken: () => Promise.resolve('test-token'),
  };
});

let role = 'STUDENT';
function stubAccount() {
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            id: 'm1',
            email: 'a@x.test',
            role,
            preferredLanguage: 'en',
            contentLanguage: 'en',
            emailVerified: true,
          }),
          { status: 200 },
        ),
      ),
    ),
  );
}

beforeEach(stubAccount);
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function showHeader() {
  render(
    <AppProviders>
      <SiteHeader />
    </AppProviders>,
  );
  await screen.findByText('My profile');
  // give the account reply time to arrive
  await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalled());
  await new Promise((resolve) => setTimeout(resolve, 50));
}

describe('the Admin button in the header', () => {
  it('is shown to the Owner', async () => {
    role = 'OWNER';
    stubAccount();
    await showHeader();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeTruthy();
  });

  it.each(['EDITOR', 'STUDENT'])('is not shown to a %s', async (value) => {
    role = value;
    stubAccount();
    await showHeader();
    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  });
});

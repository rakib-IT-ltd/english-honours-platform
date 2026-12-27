import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { ContinueCard } from '../src/components/layout/ContinueCard';
import { AppProviders } from '../src/components/providers/AppProviders';
import type { SignedInUser } from '../src/lib/auth/authClient';

const fake = vi.hoisted(() => ({ signedIn: true }));
vi.mock('../src/lib/auth/authClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/auth/authClient')>();
  return {
    ...actual,
    isAuthConfigured: () => true,
    subscribeToAuth: (callback: (user: SignedInUser | null) => void) => {
      callback(
        fake.signedIn ? ({ email: 'a@x.test', displayName: 'Test Student' } as SignedInUser) : null,
      );
      return () => undefined;
    },
    getIdToken: () => Promise.resolve(fake.signedIn ? 'test-token' : null),
  };
});

// Clearly labelled TEST data only.
let reply: unknown;
const calls: { url: string; auth: string | null }[] = [];

beforeEach(() => {
  fake.signedIn = true;
  calls.length = 0;
  reply = {
    current: {
      bookId: 'b1',
      bookTitleEn: 'Test Book',
      bookTitleBn: null,
      sectionId: 's2',
      sectionTitleEn: 'Test Section Two',
      sectionTitleBn: null,
      completedSections: 1,
      totalSections: 4,
      allDone: false,
    },
  };
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (!url.endsWith('/me/study/continue')) {
        // the account itself, loaded by the providers
        const me = {
          id: 'm1',
          email: 'a@x.test',
          role: 'STUDENT',
          preferredLanguage: 'en',
          contentLanguage: 'en',
          emailVerified: true,
        };
        return Promise.resolve(new Response(JSON.stringify(me), { status: 200 }));
      }
      calls.push({ url, auth: new Headers(init?.headers).get('Authorization') });
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function open() {
  render(
    <AppProviders>
      <ContinueCard />
    </AppProviders>,
  );
}

describe('the "continue where you left off" card', () => {
  it('links straight back to the section, with how far the book has come', async () => {
    open();
    const link = await screen.findByRole('link', { name: /Continue/ });
    expect(link.getAttribute('href')).toBe('/study/read?book=b1&section=s2');
    expect(screen.getByText('1 of 4 parts finished')).toBeTruthy();
    expect(screen.getByText('Test Book')).toBeTruthy();
    expect(calls[0]).toEqual({
      url: 'http://api.test/api/v1/me/study/continue',
      auth: 'Bearer test-token',
    });
  });

  it('offers to read again when the whole book is finished', async () => {
    reply = {
      current: {
        ...(reply as { current: object }).current,
        completedSections: 4,
        allDone: true,
      },
    };
    open();
    expect(await screen.findByRole('link', { name: /Read again/ })).toBeTruthy();
    expect(screen.getByText('You have finished every part of this book.')).toBeTruthy();
  });

  it('shows nothing before anything was opened, and nothing when signed out', async () => {
    reply = { current: null };
    open();
    await waitFor(() => expect(calls.length).toBe(1));
    expect(screen.queryByRole('link')).toBeNull();
    cleanup();
    calls.length = 0;
    fake.signedIn = false;
    open();
    expect(screen.queryByRole('region')).toBeNull();
    expect(calls).toEqual([]);
  });
});

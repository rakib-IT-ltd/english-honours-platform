import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { StudyFrame } from '../src/components/study/StudyFrame';
import { StudyItems } from '../src/components/study/StudyItems';
import type { SignedInUser } from '../src/lib/auth/authClient';
import type { StudyItem } from '../src/types/study';

/** Controllable stand-in for Firebase: no network, no real accounts. */
const fake = vi.hoisted(() => ({ user: null as { email: string | null } | null }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('../src/lib/auth/authClient', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/auth/authClient')>();
  return {
    ...actual,
    isAuthConfigured: () => true,
    subscribeToAuth: (callback: (user: SignedInUser | null) => void) => {
      callback(fake.user as SignedInUser | null);
      return () => undefined;
    },
    getIdToken: () => Promise.resolve(fake.user ? 'test-token' : null),
  };
});

// Clearly labelled TEST data only.
const summary: StudyItem = {
  id: 'a',
  kind: 'SUMMARY',
  sequence: 1,
  textEn: 'Test summary',
  textBn: 'পরীক্ষা সারাংশ',
  noteEn: null,
  noteBn: null,
  languages: {
    en: { text: 'Test summary', note: null, version: 1, publishedAt: null },
    bn: { text: 'পরীক্ষা সারাংশ', note: null, version: 1, publishedAt: null },
  },
};

const account = (contentLanguage: 'en' | 'bn') => ({
  id: 'user-1',
  email: 'student@example.test',
  displayName: 'Test Student',
  role: 'STUDENT',
  preferredLanguage: 'en',
  contentLanguage,
  profile: null,
});

function stubApi(initial: 'en' | 'bn') {
  let current = initial;
  const patches: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { contentLanguage?: 'en' | 'bn' };
        patches.push(body);
        if (body.contentLanguage) current = body.contentLanguage;
      }
      return Promise.resolve(new Response(JSON.stringify(account(current)), { status: 200 }));
    }),
  );
  return patches;
}

function show() {
  return render(
    <AppProviders>
      <StudyFrame bookId="b1" active="reading" header={null}>
        <StudyItems kind="SUMMARY" items={[summary]} language="en" />
      </StudyFrame>
    </AppProviders>,
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  fake.user = null;
});

describe('Study material language and the account', () => {
  it('starts from the language saved on the account when signed in', async () => {
    fake.user = { email: 'student@example.test' };
    stubApi('bn');
    show();
    expect(await screen.findByText('পরীক্ষা সারাংশ')).toBeTruthy();
    expect(screen.queryByText('Test summary')).toBeNull();
  });

  it('saves a change to the account, without touching the interface language', async () => {
    fake.user = { email: 'student@example.test' };
    const patches = stubApi('en');
    show();
    await screen.findByText('Test summary');
    const group = screen.getByRole('group', { name: 'Study material language' });
    fireEvent.click(within(group).getByRole('button', { name: 'বাংলা' }));
    await waitFor(() => expect(patches).toEqual([{ contentLanguage: 'bn' }]));
    expect(await screen.findByText('পরীক্ষা সারাংশ')).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');
  });

  it('saves a choice made while signed out once the student signs in', async () => {
    window.localStorage.setItem('ehp.contentLanguage', 'bn');
    window.localStorage.setItem('ehp.contentLanguage.unsaved', '1');
    fake.user = { email: 'student@example.test' };
    const patches = stubApi('en');
    show();
    await waitFor(() => expect(patches).toEqual([{ contentLanguage: 'bn' }]));
    expect(await screen.findByText('পরীক্ষা সারাংশ')).toBeTruthy();
    expect(window.localStorage.getItem('ehp.contentLanguage.unsaved')).toBeNull();
  });

  it('lets the account win when nothing was chosen while signed out', async () => {
    window.localStorage.setItem('ehp.contentLanguage', 'en');
    fake.user = { email: 'student@example.test' };
    const patches = stubApi('bn');
    show();
    expect(await screen.findByText('পরীক্ষা সারাংশ')).toBeTruthy();
    expect(patches).toEqual([]);
  });
});

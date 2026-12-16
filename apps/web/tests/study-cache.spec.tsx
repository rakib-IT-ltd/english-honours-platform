import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { ReaderView } from '../src/components/study/ReaderView';
import { StudyCentre } from '../src/components/study/StudyCentre';
import {
  MAX_SAVED_SECTIONS,
  forgetSections,
  readSavedSection,
  saveSection,
  savedSectionIdsOfBook,
} from '../src/lib/studyCache';
import type { SectionDetail } from '../src/types/study';

const search = vi.hoisted(() => ({ value: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search.value),
}));

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Clearly labelled TEST data only: not real academic material.
const detail = (id: string, bookId = 'b1'): SectionDetail => ({
  id,
  bookId,
  sequence: 1,
  titleEn: `Test Section ${id}`,
  titleBn: null,
  subtitleEn: null,
  subtitleBn: null,
  isSample: false,
  items: [
    {
      id: `item-${id}`,
      kind: 'SUMMARY',
      sequence: 1,
      textEn: `Test summary of ${id}.`,
      textBn: null,
      noteEn: null,
      noteBn: null,
    },
  ],
  previousSectionId: null,
  nextSectionId: null,
});

describe('saved copies on the device', () => {
  it('saves, reads back, and forgets', () => {
    saveSection(detail('s1'));
    expect(readSavedSection('s1')?.titleEn).toBe('Test Section s1');
    forgetSections(['s1']);
    expect(readSavedSection('s1')).toBeNull();
  });

  it('keeps only the most recently read sections', () => {
    for (let i = 0; i < MAX_SAVED_SECTIONS + 3; i += 1) saveSection(detail(`s${i}`));
    expect(readSavedSection('s0')).toBeNull();
    expect(readSavedSection(`s${MAX_SAVED_SECTIONS + 2}`)).not.toBeNull();
    saveSection(detail('s3')); // reading s3 again makes it the newest
    expect(savedSectionIdsOfBook('b1')[0]).toBe('s3');
  });

  it('treats a damaged copy as missing and lists saved sections per book', () => {
    window.localStorage.setItem('ehp.study.section.v1:bad', '{not json');
    expect(readSavedSection('bad')).toBeNull();
    saveSection(detail('a', 'b1'));
    saveSection(detail('b', 'b2'));
    expect(savedSectionIdsOfBook('b2')).toEqual(['b']);
  });
});

function stubFetch(handler: (path: string) => { status: number; body?: unknown } | 'offline') {
  const mock = vi.fn((input: string) => {
    const result = handler(new URL(input).pathname.replace('/api/v1', ''));
    if (result === 'offline') return Promise.reject(new TypeError('Failed to fetch'));
    return Promise.resolve({
      ok: result.status >= 200 && result.status < 300,
      status: result.status,
      json: () => Promise.resolve(result.body ?? {}),
    });
  });
  vi.stubGlobal('fetch', mock);
  return mock;
}
const wrap = (node: React.ReactNode) => render(<AppProviders>{node}</AppProviders>);

describe('reading a section', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
    search.value = 'book=b1&section=s1';
  });

  it('saves what it loads', async () => {
    stubFetch((path) =>
      path === '/sections/s1' ? { status: 200, body: detail('s1') } : { status: 404 },
    );
    wrap(<ReaderView />);
    expect(await screen.findByText('Test summary of s1.')).toBeTruthy();
    await waitFor(() => expect(readSavedSection('s1')).not.toBeNull());
  });

  it('shows the saved copy with a notice when the server cannot be reached', async () => {
    saveSection(detail('s1'));
    stubFetch(() => 'offline');
    wrap(<ReaderView />);
    expect(await screen.findByText('Test summary of s1.')).toBeTruthy();
    expect(await screen.findByText(/You are offline/)).toBeTruthy();
  });

  it('shows no notice while the server answers, even if a copy was saved', async () => {
    saveSection(detail('s1'));
    stubFetch((path) =>
      path === '/sections/s1' ? { status: 200, body: detail('s1') } : { status: 404 },
    );
    wrap(<ReaderView />);
    expect(await screen.findByText('Test summary of s1.')).toBeTruthy();
    expect(screen.queryByText(/You are offline/)).toBeNull();
  });

  it('drops the copy and shows an error when the section is no longer published', async () => {
    saveSection(detail('s1'));
    stubFetch(() => ({ status: 404 }));
    wrap(<ReaderView />);
    expect(await screen.findByText('Could not load this page.')).toBeTruthy();
    expect(readSavedSection('s1')).toBeNull();
    expect(screen.queryByText('Test summary of s1.')).toBeNull();
  });

  it('shows an error, not a blank page, when offline with nothing saved', async () => {
    stubFetch(() => 'offline');
    wrap(<ReaderView />);
    expect(await screen.findByText('Could not load this page.')).toBeTruthy();
  });
});

describe('checking a book against the server', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
    search.value = 'book=b1';
  });
  const book = {
    id: 'b1',
    courseId: 'c1',
    titleEn: 'Test Book',
    titleBn: null,
    author: null,
    publisher: null,
    edition: null,
    publicationYear: null,
    description: null,
    genre: null,
    sequence: 1,
    course: { id: 'c1', syllabusId: 's', code: 'T-1', titleEn: 'Test Course', titleBn: null },
  };

  it('removes saved sections the server says are gone, and keeps the rest', async () => {
    saveSection(detail('keep'));
    saveSection(detail('gone'));
    const mock = stubFetch((path) => {
      if (path === '/books/b1') return { status: 200, body: book };
      if (path === '/books/b1/sections') return { status: 200, body: [] };
      if (path === '/sync/books/b1/manifest') {
        return { status: 200, body: { bookId: 'b1', sections: [], removed: ['gone'] } };
      }
      return { status: 404 };
    });
    wrap(<StudyCentre />);
    await waitFor(() => expect(readSavedSection('gone')).toBeNull());
    expect(readSavedSection('keep')).not.toBeNull();
    const manifestCall = mock.mock.calls.map((call) => call[0]).find((u) => u.includes('manifest'));
    expect(new URL(manifestCall!).searchParams.get('known')).toBe('gone,keep');
  });

  it('asks nothing when nothing is saved', async () => {
    const mock = stubFetch((path) =>
      path === '/books/b1' ? { status: 200, body: book } : { status: 200, body: [] },
    );
    wrap(<StudyCentre />);
    await screen.findAllByRole('heading', { name: 'Test Book' });
    expect(mock.mock.calls.some((call) => call[0].includes('manifest'))).toBe(false);
  });

  it('forgets a whole book that is no longer published', async () => {
    saveSection(detail('a'));
    stubFetch((path) => {
      if (path === '/sync/books/b1/manifest') return { status: 404 };
      return { status: 200, body: path === '/books/b1' ? book : [] };
    });
    wrap(<StudyCentre />);
    await waitFor(() => expect(readSavedSection('a')).toBeNull());
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { SearchView, itemHref } from '../src/components/search/SearchView';
import type { SearchItem, SearchResults } from '../src/types/search';

const nav = vi.hoisted(() => ({ query: '', pushed: [] as string[] }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: (href: string) => nav.pushed.push(href) }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));

// Clearly labelled TEST data only: not real academic material.
const item = (over: Partial<SearchItem>): SearchItem => ({
  itemId: 'i1',
  kind: 'SUMMARY',
  language: 'en',
  field: 'text',
  snippet: 'A test summary mentioning irony here',
  sectionId: 'sec1',
  sectionTitleEn: 'Test Section',
  sectionTitleBn: null,
  isQuestionBank: false,
  bookId: 'b1',
  bookTitleEn: 'Test Book',
  bookTitleBn: null,
  ...over,
});

let reply: SearchResults;
const requested: string[] = [];

beforeEach(() => {
  nav.query = '';
  nav.pushed.length = 0;
  requested.length = 0;
  reply = { query: 'irony', books: [], sections: [], items: [] };
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      requested.push(String(input));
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
      <SearchView />
    </AppProviders>,
  );
}

describe('the search page: writers', () => {
  it('lists matching writers and their works, linking to the profile pages', async () => {
    nav.query = 'q=testword';
    reply = {
      query: 'testword',
      books: [],
      sections: [],
      items: [],
      writers: [
        { slug: 'test-writer', name: 'TEST Writer', nationality: 'Testish', occupation: 'Poet' },
      ],
      works: [
        {
          slug: 'a-work',
          title: 'TEST Work',
          genre: 'POETRY',
          writerSlug: 'test-writer',
          writerName: 'TEST Writer',
        },
      ],
    };
    open();
    const writer = (await screen.findByText('TEST Writer', { selector: 'a' })) as HTMLAnchorElement;
    expect(writer.getAttribute('href')).toBe('/writers/profile?slug=test-writer');
    const work = screen.getByText('TEST Work') as HTMLAnchorElement;
    expect(work.getAttribute('href')).toBe('/writers/work?writer=test-writer&work=a-work');
  });

  it('still works with a server that does not send writers', async () => {
    nav.query = 'q=nothing';
    reply = { query: 'nothing', books: [], sections: [], items: [] };
    open();
    expect(await screen.findByText(/Nothing found/)).toBeTruthy();
  });
});

describe('the search page', () => {
  it('asks the API only for a search of two or more letters', () => {
    nav.query = 'q=a';
    open();
    expect(screen.getByText('Type at least two letters.')).toBeTruthy();
    expect(requested).toEqual([]);
  });

  it('puts what was typed in the address, so a search can be shared and goes back', () => {
    open();
    fireEvent.change(screen.getByLabelText('What are you looking for?'), {
      target: { value: 'test word' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(nav.pushed).toEqual(['/search?q=test+word']);
  });

  it('shows books, parts and material as links, each in its own group', async () => {
    nav.query = 'q=irony';
    reply = {
      query: 'irony',
      books: [{ id: 'b1', titleEn: 'Test Book', titleBn: null, author: 'Test Author' }],
      sections: [
        {
          id: 'sec1',
          bookId: 'b1',
          titleEn: 'Test Section',
          titleBn: null,
          bookTitleEn: 'Test Book',
          bookTitleBn: null,
        },
      ],
      items: [item({})],
    };
    open();
    expect(await screen.findByRole('heading', { name: 'Books' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Parts of books' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Study material' })).toBeTruthy();
    const link = screen.getByRole('link', { name: 'A test summary mentioning irony here' });
    expect(link.getAttribute('href')).toBe('/study/read?book=b1&section=sec1&view=summary');
    expect(requested[0]).toBe('http://api.test/api/v1/search?q=irony');
  });

  it('says so when nothing matches', async () => {
    nav.query = 'q=nothing';
    open();
    expect(await screen.findByText(/Nothing found/)).toBeTruthy();
  });
});

describe('where a found unit opens', () => {
  it("a question in the book's question list opens that list", () => {
    expect(itemHref(item({ kind: 'QUESTION_ANSWER', isQuestionBank: true }))).toBe(
      '/study/resource?book=b1&kind=qa',
    );
  });
  it('anything else opens its section on the matching tab', () => {
    expect(itemHref(item({ kind: 'VOCABULARY' }))).toBe(
      '/study/read?book=b1&section=sec1&view=vocabulary',
    );
  });
});

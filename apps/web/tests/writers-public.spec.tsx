import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { HomeWriters } from '../src/components/layout/HomeWriters';
import { WriterProfile } from '../src/components/writers/WriterProfile';
import { WritersLibrary } from '../src/components/writers/WritersLibrary';
import { lifeSpan } from '../src/components/writers/writerView';
import { writerHref, writerWorkHref, writersHref } from '../src/lib/routes';

const nav = vi.hoisted(() => ({ query: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.query),
}));

// Clearly labelled TEST data only: not real academic material.
const card = (over: Record<string, unknown> = {}) => ({
  id: 'w1',
  slug: 'test-writer',
  name: 'Test Writer',
  birthYear: 1800,
  deathYear: 1870,
  birthLabel: null,
  deathLabel: null,
  nationality: 'Testish',
  occupation: 'Test author',
  intro: 'TEST',
  periods: ['VICTORIAN'],
  categories: ['NOVELIST'],
  featured: true,
  portrait: null,
  ...over,
});
const library = (writers: unknown[]) => ({
  total: writers.length,
  writers,
  facets: {
    periods: [{ value: 'VICTORIAN', count: 1 }],
    categories: [{ value: 'NOVELIST', count: 1 }],
    nationalities: [{ value: 'Testish', count: 1 }],
    letters: [{ value: 'W', count: 1 }],
  },
});
const image = (over: Record<string, unknown> = {}) => ({
  id: 'i1',
  path: '/study-images/x',
  role: 'PLACE',
  sectionKey: null,
  inGallery: true,
  isPrimary: false,
  caption: 'TEST place',
  explanation: 'TEST explanation',
  connection: null,
  altText: 'TEST alt',
  sourceName: 'TEST source',
  sourceUrl: 'https://example.test/s',
  creator: 'TEST creator',
  licence: 'TEST licence',
  licenceUrl: null,
  ...over,
});
const profile = {
  ...card(),
  fullName: 'Test Writer Full',
  sections: [
    { key: 'introduction', html: null, text: 'TEST introduction text' },
    { key: 'early-life', html: null, text: 'TEST early life' },
  ],
  images: [image({ sectionKey: 'early-life' }), image({ id: 'i2', caption: 'TEST gallery pic' })],
  works: [
    {
      id: 'k1',
      slug: 'a-work',
      title: 'TEST Work',
      genre: 'NOVEL',
      publicationInfo: null,
      certainty: 'DISPUTED',
      summary: null,
      bookId: 'b1',
    },
  ],
  timeline: [{ id: 't1', yearLabel: 'c. 1830', text: 'TEST event', certainty: 'APPROXIMATE' }],
  references: [{ id: 'r1', citation: 'TEST reference', url: null }],
  examQuestions: [
    {
      id: 'q1',
      type: 'SHORT',
      question: 'TEST practice?',
      answerNotes: null,
      sourceVerified: false,
      sourceNote: null,
    },
    {
      id: 'q2',
      type: 'SHORT',
      question: 'TEST verified?',
      answerNotes: null,
      sourceVerified: true,
      sourceNote: 'TEST paper',
    },
  ],
};

let reply: unknown;
const urls: string[] = [];
beforeEach(() => {
  urls.length = 0;
  nav.query = '';
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      urls.push(String(input));
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

const wrap = (node: React.ReactNode) => render(<AppProviders>{node}</AppProviders>);

describe('writer links and dates', () => {
  it('builds the page addresses', () => {
    expect(writersHref()).toBe('/writers');
    expect(writersHref({ period: 'MODERN', q: '' })).toBe('/writers?period=MODERN');
    expect(writerHref('a-b')).toBe('/writers/profile?slug=a-b');
    expect(writerWorkHref('a', 'b')).toBe('/writers/work?writer=a&work=b');
  });
  it('writes the life span, preferring the Owner’s labels', () => {
    expect(lifeSpan({ birthYear: 1564, deathYear: 1616, birthLabel: null, deathLabel: null })).toBe(
      '1564 – 1616',
    );
    expect(
      lifeSpan({ birthYear: 1564, deathYear: 1616, birthLabel: 'baptised 1564', deathLabel: null }),
    ).toBe('baptised 1564 – 1616');
    expect(lifeSpan({ birthYear: null, deathYear: null, birthLabel: null, deathLabel: null })).toBe(
      '',
    );
  });
});

describe('home section', () => {
  it('keeps its place with a plain note, and no writers or link, until one is published', async () => {
    reply = library([]);
    const { container } = wrap(<HomeWriters />);
    expect(await screen.findByText(/will appear here soon/)).toBeTruthy();
    expect(container.querySelector('.home-writer')).toBeNull();
    expect(screen.queryByText(/View All Writers/)).toBeNull();
  });
  it('shows featured writers and the link to all', async () => {
    reply = library([
      card(),
      card({ id: 'w2', slug: 'other', name: 'Other One', featured: false }),
    ]);
    wrap(<HomeWriters />);
    expect(await screen.findByText('Test Writer')).toBeTruthy();
    expect(screen.queryByText('Other One')).toBeNull();
    expect((screen.getByText(/View All Writers/) as HTMLAnchorElement).getAttribute('href')).toBe(
      '/writers',
    );
  });
});

describe('library', () => {
  it('lists writers, uses initials without a verified portrait, and filters', async () => {
    reply = library([card()]);
    wrap(<WritersLibrary />);
    expect(await screen.findByText('Test Writer')).toBeTruthy();
    expect(screen.getByText('T')).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Literary period/), { target: { value: 'VICTORIAN' } });
    await waitFor(() => expect(urls.some((url) => url.includes('period=VICTORIAN'))).toBe(true));
  });
  it('says so when nothing matches', async () => {
    reply = library([]);
    wrap(<WritersLibrary />);
    expect(await screen.findByText(/No writer profiles have been published yet/)).toBeTruthy();
  });
});

describe('profile', () => {
  it('shows sections, pictures in place with credits, works, timeline certainty and honest question labels', async () => {
    nav.query = 'slug=test-writer';
    reply = profile;
    wrap(<WriterProfile />);
    expect(await screen.findByText('TEST introduction text')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Early life' })).toBeTruthy();
    expect(screen.getAllByText(/Source:/).length).toBeGreaterThan(0);
    expect(screen.getByText('TEST Work')).toBeTruthy();
    expect(screen.getByText(/disputed date/)).toBeTruthy();
    expect(screen.getByText('Study this text in the library')).toBeTruthy();
    expect(screen.getByText(/Approximate date/)).toBeTruthy();
    expect(screen.getByText('Previous examination question')).toBeTruthy();
    expect(screen.getByText(/Practice question · Short/)).toBeTruthy();
    expect(screen.getByText('Source: TEST paper')).toBeTruthy();
  });
  it('opens a gallery picture in a lightbox and closes it with Escape', async () => {
    nav.query = 'slug=test-writer';
    reply = profile;
    wrap(<WriterProfile />);
    fireEvent.click(await screen.findByLabelText('Open: TEST gallery pic'));
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('says when the writer is not found', async () => {
    nav.query = 'slug=nobody';
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(new Response('{}', { status: 404 }))),
    );
    wrap(<WriterProfile />);
    expect(await screen.findByText(/This writer was not found/)).toBeTruthy();
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { WordOfTheDayCard } from '../src/components/layout/WordOfTheDayCard';
import { AppProviders } from '../src/components/providers/AppProviders';

// Clearly labelled TEST data only.
let reply: unknown;
const urls: string[] = [];

beforeEach(() => {
  urls.length = 0;
  reply = {
    date: '2026-12-26',
    word: {
      itemId: 'i1',
      word: 'TEST-WORD',
      meaningBn: 'টেস্ট-অর্থ',
      noteEn: 'TEST note',
      exampleEn: 'TEST example sentence.',
      bookId: 'b1',
      bookTitleEn: 'Test Book',
      bookTitleBn: null,
      sectionId: 's1',
      sectionTitleEn: 'Test Section',
      sectionTitleBn: null,
    },
  };
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input);
      urls.push(url);
      return Promise.resolve(new Response(JSON.stringify(reply), { status: 200 }));
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('word of the day card', () => {
  it('shows only the word, its Bangla meaning, the English explanation and an example', async () => {
    const { container } = render(
      <AppProviders>
        <WordOfTheDayCard />
      </AppProviders>,
    );
    expect(await screen.findByText('TEST-WORD')).toBeTruthy();
    expect(screen.getByText('টেস্ট-অর্থ')).toBeTruthy();
    expect(screen.getByText('TEST note')).toBeTruthy();
    expect(screen.getByText('TEST example sentence.')).toBeTruthy();
    expect(container.querySelector('a')).toBeNull(); // no book link, nothing else
    expect(urls.some((u) => u.endsWith('/study/word-of-the-day'))).toBe(true);
  });

  it('leaves out the example when the word has none', async () => {
    reply = {
      date: '2026-12-26',
      word: { ...(reply as { word: object }).word, exampleEn: null },
    };
    const { container } = render(
      <AppProviders>
        <WordOfTheDayCard />
      </AppProviders>,
    );
    expect(await screen.findByText('TEST-WORD')).toBeTruthy();
    expect(container.querySelector('.word-example')).toBeNull();
  });

  it('shows nothing while no vocabulary has been published', async () => {
    reply = { date: '2026-12-26', word: null };
    const { container } = render(
      <AppProviders>
        <WordOfTheDayCard />
      </AppProviders>,
    );
    await waitFor(() => expect(urls.some((u) => u.endsWith('/study/word-of-the-day'))).toBe(true));
    expect(container.querySelector('.word-card')).toBeNull();
  });
});

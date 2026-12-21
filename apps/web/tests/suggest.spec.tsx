import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppProviders } from '../src/components/providers/AppProviders';
import { SuggestForm } from '../src/components/suggest/SuggestForm';

const search = vi.hoisted(() => ({ value: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(search.value),
}));

// Clearly labelled TEST data only: not real academic material.
const routes: Record<string, unknown> = {
  '/universities': [{ id: 'u1', nameEn: 'Test University', nameBn: null, code: 'tu' }],
  '/academic-programs': [
    {
      id: 'p1',
      nameEn: 'Test Program',
      nameBn: null,
      universityId: 'u1',
      departmentId: 'd1',
      code: 'tp',
    },
  ],
  '/academic-levels': [
    { id: 'l1', nameEn: 'Test Year', nameBn: null, code: 'ty', sequence: 1 },
    { id: 'l2', nameEn: 'Other Year', nameBn: null, code: 'oy', sequence: 2 },
  ],
  '/syllabuses': [
    {
      id: 's1',
      academicSessionId: 'a1',
      versionLabel: 'T',
      verificationStatus: 'DRAFT',
      isCurrent: true,
    },
  ],
  '/courses': [
    {
      id: 'c1',
      syllabusId: 's1',
      code: 'T-101',
      titleEn: 'Test Subject',
      titleBn: null,
      sequence: 1,
    },
  ],
  '/books': [
    { id: 'b1', courseId: 'c1', titleEn: 'Test Book', titleBn: null, sequence: 1 },
    { id: 'b2', courseId: 'c2', titleEn: 'Elsewhere Book', titleBn: null, sequence: 2 },
  ],
  '/books/b1/sections': [
    {
      id: 'sec1',
      bookId: 'b1',
      sequence: 1,
      titleEn: 'Test Section',
      titleBn: null,
      subtitleEn: null,
      subtitleBn: null,
      isSample: false,
      availableKinds: ['SUMMARY'],
    },
  ],
};

const posts: { url: string; body: Record<string, unknown> }[] = [];
let postStatus = 201;

beforeEach(() => {
  posts.length = 0;
  postStatus = 201;
  search.value = '';
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      const path = url.pathname.replace('/api/v1', '');
      if (init?.method === 'POST') {
        posts.push({ url: path, body: JSON.parse(String(init.body)) as Record<string, unknown> });
        return new Response('{"received":true}', { status: postStatus });
      }
      const body = routes[path];
      return body === undefined
        ? new Response('{}', { status: 404 })
        : new Response(JSON.stringify(body), { status: 200 });
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Chooses an option once the step has loaded it. */
async function pick(label: string, value: string) {
  const select = (await screen.findByLabelText(label)) as HTMLSelectElement;
  await waitFor(() => expect(Array.from(select.options).some((o) => o.value === value)).toBe(true));
  fireEvent.change(select, { target: { value } });
}

function open() {
  render(
    <AppProviders>
      <SuggestForm />
    </AppProviders>,
  );
}

describe('Suggest an improvement', () => {
  it('walks university, program, year, subject and book, then sends a pending suggestion', async () => {
    open();
    // one university and one program are chosen for the reader
    await waitFor(() =>
      expect((screen.getByLabelText('University') as HTMLSelectElement).value).toBe('u1'),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('Program') as HTMLSelectElement).value).toBe('p1'),
    );
    // the book list stays empty until the year and subject are chosen
    expect((screen.getByLabelText('Book') as HTMLSelectElement).disabled).toBe(true);
    await pick('Academic year', 'l1');
    await pick('Subject', 'c1');
    const book = screen.getByLabelText('Book') as HTMLSelectElement;
    await waitFor(() => expect(book.disabled).toBe(false));
    // only the books of the chosen subject are offered
    expect(Array.from(book.options).map((o) => o.text)).toEqual(['Choose…', 'Test Book']);
    await pick('Book', 'b1');
    await pick('Section', 'sec1');
    fireEvent.change(screen.getByLabelText('Study resource'), { target: { value: 'SUMMARY' } });
    fireEvent.change(screen.getByLabelText('Your suggestion'), {
      target: { value: 'The second sentence has a typing mistake.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send suggestion' }));
    await screen.findByText('Thank you. Your suggestion has been received.');
    expect(posts).toHaveLength(1);
    expect(posts[0]!.url).toBe('/suggestions');
    expect(posts[0]!.body).toMatchObject({
      bookId: 'b1',
      sectionId: 'sec1',
      kind: 'SUMMARY',
      message: 'The second sentence has a typing mistake.',
      website: '',
    });
    // the form can never name a status or a reviewer
    expect(posts[0]!.body).not.toHaveProperty('status');
  });

  it('asks for a book and a real message before sending', async () => {
    open();
    await screen.findByLabelText('Academic year');
    fireEvent.change(screen.getByLabelText('Your suggestion'), { target: { value: 'hi' } });
    fireEvent.submit(screen.getByRole('button', { name: 'Send suggestion' }).closest('form')!);
    expect(
      await screen.findByText('Please choose the book your suggestion is about.'),
    ).toBeTruthy();
    expect(posts).toHaveLength(0);
  });

  it('opens already on the book being read', async () => {
    search.value = 'book=b1&section=sec1';
    routes['/books/b1'] = {
      id: 'b1',
      courseId: 'c1',
      titleEn: 'Test Book',
      titleBn: null,
      sequence: 1,
      course: { id: 'c1', syllabusId: 's1', code: 'T-101', titleEn: 'Test Subject', titleBn: null },
    };
    routes['/syllabuses/s1'] = {
      id: 's1',
      universityId: 'u1',
      academicProgramId: 'p1',
      academicLevelId: 'l1',
    };
    open();
    await waitFor(() =>
      expect((screen.getByLabelText('Book') as HTMLSelectElement).value).toBe('b1'),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('Section') as HTMLSelectElement).value).toBe('sec1'),
    );
    expect((screen.getByLabelText('Academic year') as HTMLSelectElement).value).toBe('l1');
  });

  it('shows a friendly message when too many suggestions were sent', async () => {
    postStatus = 429;
    open();
    await pick('Academic year', 'l1');
    await pick('Subject', 'c1');
    await waitFor(() =>
      expect((screen.getByLabelText('Book') as HTMLSelectElement).disabled).toBe(false),
    );
    await pick('Book', 'b1');
    fireEvent.change(screen.getByLabelText('Your suggestion'), {
      target: { value: 'A real suggestion.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send suggestion' }));
    expect(await screen.findByText(/several suggestions already/)).toBeTruthy();
  });
});

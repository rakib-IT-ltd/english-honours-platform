import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import HomePage from '../src/app/(public)/page';
import { AppProviders } from '../src/components/providers/AppProviders';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const renderHome = () =>
  render(
    <AppProviders>
      <HomePage />
    </AppProviders>,
  );

afterEach(() => {
  cleanup();
  push.mockClear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// Clearly labelled TEST data only: these are not real universities or syllabuses.
const universities = [
  { id: 'u1', code: 'test-a', nameEn: 'Test University A', nameBn: null },
  { id: 'u2', code: 'test-b', nameEn: 'Test University B', nameBn: 'পরীক্ষামূলক বি' },
];
const programs = [
  { id: 'p1', universityId: 'u1', code: 'hons', nameEn: 'Test Honours', nameBn: null },
];
const levels = [
  { id: 'l1', code: 'HONOURS_1', sequence: 1, nameEn: 'Honours 1st Year', nameBn: 'অনার্স ১ম বর্ষ' },
];

function stubApi(syllabuses: unknown[]) {
  const fetchMock = vi.fn((input: string) => {
    const url = new URL(input);
    const body = url.pathname.endsWith('/universities')
      ? universities
      : url.pathname.endsWith('/academic-programs')
        ? programs
        : url.pathname.endsWith('/academic-levels')
          ? levels
          : url.pathname.endsWith('/syllabuses')
            ? syllabuses
            : [];
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('HomePage without an API (static preview)', () => {
  it('renders the title (no Bangla tagline) and an honest not-connected notice', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    renderHome();
    expect(screen.getByRole('heading', { level: 1, name: /Learn English\./ })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Move Forward.');
    expect(document.querySelector('p[lang="bn"]')).toBeNull();
    expect(screen.queryByText('ইংরেজি অনার্স লার্নিং প্ল্যাটফর্ম')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Honours/ }));
    expect(screen.getByRole('status').textContent).toContain('not connected');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not claim materials or progress tracking exist yet', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '');
    renderHome();
    // two on the page's own list, plus SSC and HSC (added later)
    expect(screen.getAllByText('Coming soon').length).toBe(4);
  });

  it('keeps Sign In disabled until authentication exists', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '');
    renderHome();
    expect((screen.getByRole('button', { name: /Sign In/ }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it('switches the interface to Bangla and back', () => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '');
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'বাংলা' }));
    expect(document.documentElement.lang).toBe('bn');
    fireEvent.click(screen.getByRole('button', { name: /অনার্স/ }));
    expect(screen.getByText('আপনার বিশ্ববিদ্যালয় নির্বাচন করুন')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(document.documentElement.lang).toBe('en');
  });
});

describe('HomePage selector with an API', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  });

  async function pick(name: string) {
    const button = await screen.findByRole('button', { name: new RegExp(name) });
    fireEvent.click(button);
  }

  it('walks university -> program -> level and shows an empty state when no syllabus exists', async () => {
    const fetchMock = stubApi([]);
    renderHome();

    expect(screen.queryByText('Choose your program')).toBeNull();
    await pick('Honours');
    await pick('Test University A');
    await pick('Honours 1st Year');

    await waitFor(() =>
      expect(
        screen.getByText('No syllabus has been published for this selection yet.'),
      ).toBeTruthy(),
    );
    // Choosing the level opens the syllabus page.
    expect(push).toHaveBeenCalledWith('/syllabus?university=u1&program=p1&level=l1');
    const urls = fetchMock.mock.calls.map((call) => call[0]);
    expect(urls).toContain(
      'http://api.test/api/v1/syllabuses?universityId=u1&academicProgramId=p1&academicLevelId=l1&isCurrent=true',
    );
  });

  it('shows a syllabus version with its verification status, never assuming it is verified', async () => {
    stubApi([
      { id: 's1', versionLabel: 'TEST-v1', verificationStatus: 'UNVERIFIED', isCurrent: true },
    ]);
    renderHome();
    await pick('Honours');
    await pick('Test University A');
    await pick('Honours 1st Year');
    await waitFor(() => expect(screen.getByText('Not yet verified')).toBeTruthy());
    expect(screen.queryByText('Verified against an official source')).toBeNull();
  });

  it('uses Bangla names when available and falls back to English otherwise', async () => {
    stubApi([]);
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'বাংলা' }));
    fireEvent.click(screen.getByRole('button', { name: /অনার্স/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /পরীক্ষামূলক বি/ })).toBeTruthy());
    expect(screen.getByRole('button', { name: /Test University A/ })).toBeTruthy();
  });

  it('tells the user when the API cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new Error('network'))),
    );
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /Honours/ }));
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toContain('Could not load data'),
    );
  });
});

describe('the level cards', () => {
  beforeEach(() => {
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://api.test/api/v1');
  });

  it('shows the four levels; SSC and HSC wait for later and cannot be opened', () => {
    stubApi([]);
    renderHome();
    expect((screen.getByRole('button', { name: /SSC/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /HSC/ }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: /Honours/ }) as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect((screen.getByRole('button', { name: /Masters/ }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('asks only for programmes of the chosen kind, and says so when a university has none', async () => {
    const fetchMock = vi.fn((input: string) => {
      const url = new URL(input);
      const body = url.pathname.endsWith('/universities')
        ? universities
        : url.pathname.endsWith('/academic-programs')
          ? []
          : [];
      return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
    });
    vi.stubGlobal('fetch', fetchMock);
    renderHome();
    fireEvent.click(screen.getByRole('button', { name: /Masters/ }));
    fireEvent.click(await screen.findByRole('button', { name: /Test University A/ }));
    await screen.findByText('This level has not been published for this university yet.');
    const urls = fetchMock.mock.calls.map((call) => call[0]);
    expect(urls.some((url) => url.includes('programmeType=MASTERS'))).toBe(true);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { publishBlockers, yearOrNull } from '../src/lib/writerRules';
import type { WriterDetails } from '../src/types/writers';

const api = vi.hoisted(() => ({
  listWriters: vi.fn(),
  createWriter: vi.fn(),
  getWriter: vi.fn(),
  changeWriter: vi.fn(),
  deleteWriter: vi.fn(),
  setWriterStatus: vi.fn(),
  saveWriterSection: vi.fn(),
  addWriterImage: vi.fn(),
  changeWriterImage: vi.fn(),
  deleteWriterImage: vi.fn(),
  addWriterWork: vi.fn(),
  addWriterItem: vi.fn(),
  changeWriterItem: vi.fn(),
  deleteWriterItem: vi.fn(),
}));
const auth = vi.hoisted(() => ({ role: 'OWNER' as 'OWNER' | 'EDITOR' }));
const nav = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});
vi.mock('../src/components/admin/AdminGate', () => ({
  AdminGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../src/components/providers/AppProviders', () => ({
  useAuth: () => ({ me: { role: auth.role } }),
}));
vi.mock('../src/components/admin/RichTextEditor', () => ({
  RichTextEditor: ({
    value,
    onChange,
    label,
  }: {
    value: string;
    onChange: (v: string) => void;
    label: string;
  }) => (
    <textarea aria-label={label} value={value} onChange={(event) => onChange(event.target.value)} />
  ),
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => ({ get: () => 'w1' }),
}));

import { WriterList } from '../src/components/admin/WriterList';
import { WriterEditor } from '../src/components/admin/WriterEditor';

// Clearly labelled TEST data only.
const writer = (over: Partial<WriterDetails> = {}): WriterDetails => ({
  id: 'w1',
  slug: 'test-writer',
  name: 'Test Writer',
  fullName: 'Test Writer',
  sortName: 'Writer, Test',
  birthYear: null,
  deathYear: null,
  birthLabel: null,
  deathLabel: null,
  nationality: 'Testish',
  occupation: 'Test author',
  intro: 'TEST summary',
  periods: [],
  categories: [],
  featured: false,
  status: 'DRAFT',
  publishedAt: null,
  sections: [],
  missingSections: ['introduction', 'early-life'],
  images: [
    {
      id: 'i1',
      imageId: 'img',
      path: '/study-images/img',
      role: 'PORTRAIT',
      sectionKey: null,
      inGallery: true,
      isPrimary: false,
      sequence: 0,
      caption: 'TEST picture',
      explanation: null,
      connection: null,
      altText: null,
      sourceName: null,
      sourceUrl: null,
      creator: null,
      licence: null,
      licenceUrl: null,
      licenceVerified: false,
      missing: ['altText', 'sourceName', 'licence'],
    },
  ],
  works: [],
  timeline: [],
  references: [],
  examQuestions: [],
  ...over,
});

beforeEach(() => {
  auth.role = 'OWNER';
  for (const fn of Object.values(api)) fn.mockReset();
  nav.push.mockReset();
});
afterEach(cleanup);

describe('writer helpers', () => {
  it('reads years', () => {
    expect(yearOrNull('1564')).toBe(1564);
    expect(yearOrNull(' ')).toBeNull();
    expect(yearOrNull('15x')).toBeUndefined();
  });
  it('lists what blocks publishing', () => {
    expect(
      publishBlockers({ periods: [], categories: [], missingSections: ['introduction'] }),
    ).toHaveLength(3);
    expect(
      publishBlockers({ periods: ['MODERN'], categories: ['POET'], missingSections: [] }),
    ).toEqual([]);
  });
});

describe('writer list', () => {
  it('is for the Owner only', () => {
    auth.role = 'EDITOR';
    api.listWriters.mockResolvedValue([]);
    render(<WriterList />);
    expect(screen.getByText(/Only the Owner/)).toBeTruthy();
    expect(api.listWriters).not.toHaveBeenCalled();
  });

  it('shows writers and adds a draft', async () => {
    api.listWriters.mockResolvedValue([
      {
        id: 'w1',
        slug: 'test-writer',
        name: 'Test Writer',
        nationality: 'Testish',
        status: 'DRAFT',
        featured: false,
        publishedAt: null,
        updatedAt: '',
        workCount: 0,
        imageCount: 0,
        sectionCount: 2,
      },
    ]);
    api.createWriter.mockResolvedValue({ id: 'w2', slug: 'x' });
    render(<WriterList />);
    expect(await screen.findByText('Test Writer')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New Writer' } });
    fireEvent.change(screen.getByLabelText('Nationality'), { target: { value: 'Testish' } });
    fireEvent.change(screen.getByLabelText('Occupation'), { target: { value: 'Poet' } });
    fireEvent.change(screen.getByLabelText(/One-paragraph summary/), { target: { value: 'TEST' } });
    fireEvent.click(screen.getByText('Add as a draft'));
    await waitFor(() => expect(nav.push).toHaveBeenCalledWith('/admin/writers/edit?id=w2'));
    expect(api.createWriter).toHaveBeenCalledWith({
      name: 'New Writer',
      nationality: 'Testish',
      occupation: 'Poet',
      intro: 'TEST',
    });
  });
});

describe('writer editor', () => {
  it('blocks publishing until the basics are filled, and says why', async () => {
    api.getWriter.mockResolvedValue(writer());
    render(<WriterEditor />);
    expect(await screen.findByText('Choose at least one literary period.')).toBeTruthy();
    expect(screen.getByText('Write the Introduction.')).toBeTruthy();
    expect((screen.getByText('Publish this writer') as HTMLButtonElement).disabled).toBe(true);
  });

  it('publishes a ready writer', async () => {
    api.getWriter.mockResolvedValue(
      writer({ periods: ['MODERN'], categories: ['POET'], missingSections: [] }),
    );
    api.setWriterStatus.mockResolvedValue({ id: 'w1', status: 'PUBLISHED' });
    render(<WriterEditor />);
    fireEvent.click(await screen.findByText('Publish this writer'));
    await waitFor(() => expect(api.setWriterStatus).toHaveBeenCalledWith('w1', true));
  });

  it('saves details, with years as numbers', async () => {
    api.getWriter.mockResolvedValue(writer());
    api.changeWriter.mockResolvedValue({ id: 'w1' });
    render(<WriterEditor />);
    fireEvent.change(await screen.findByLabelText('Birth year'), { target: { value: '1900' } });
    fireEvent.click(screen.getByLabelText('Modern'));
    fireEvent.click(screen.getByText('Save details'));
    await waitFor(() => expect(api.changeWriter).toHaveBeenCalled());
    const [id, body] = api.changeWriter.mock.calls[0] as [string, Record<string, unknown>];
    expect(id).toBe('w1');
    expect(body['birthYear']).toBe(1900);
    expect(body['deathYear']).toBeNull();
    expect(body['periods']).toEqual(['MODERN']);
  });

  it('refuses a year that is not a number without calling the server', async () => {
    api.getWriter.mockResolvedValue(writer());
    render(<WriterEditor />);
    fireEvent.change(await screen.findByLabelText('Birth year'), { target: { value: 'abc' } });
    fireEvent.click(screen.getByText('Save details'));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(api.changeWriter).not.toHaveBeenCalled();
  });

  it('saves a section', async () => {
    api.getWriter.mockResolvedValue(writer());
    api.saveWriterSection.mockResolvedValue({ key: 'introduction' });
    render(<WriterEditor />);
    fireEvent.click(await screen.findByText('Sections'));
    fireEvent.change(screen.getByLabelText('Introduction'), {
      target: { value: '<p>TEST text</p>' },
    });
    fireEvent.click(screen.getByText('Save this section'));
    await waitFor(() =>
      expect(api.saveWriterSection).toHaveBeenCalledWith('w1', 'introduction', '<p>TEST text</p>'),
    );
  });

  it('tells the Owner what a picture still lacks', async () => {
    api.getWriter.mockResolvedValue(writer());
    render(<WriterEditor />);
    fireEvent.click(await screen.findByText('Pictures'));
    expect(screen.getByText(/Hidden from readers. Still needed/)).toBeTruthy();
    expect(screen.getByText(/licence not ticked as checked/)).toBeTruthy();
  });

  it('adds a timeline date with a certainty label', async () => {
    api.getWriter.mockResolvedValue(writer());
    api.addWriterItem.mockResolvedValue({ id: 't1' });
    render(<WriterEditor />);
    fireEvent.click(await screen.findByText('Timeline'));
    fireEvent.click(screen.getByText('Add a date'));
    fireEvent.change(screen.getByLabelText(/Date as written/), { target: { value: 'c. 1590' } });
    fireEvent.change(screen.getByLabelText(/Year for ordering/), { target: { value: '1590' } });
    fireEvent.change(screen.getByLabelText('What happened'), { target: { value: 'TEST event' } });
    fireEvent.change(screen.getByLabelText('How sure is the date?'), {
      target: { value: 'APPROXIMATE' },
    });
    fireEvent.click(screen.getByText('Add'));
    await waitFor(() =>
      expect(api.addWriterItem).toHaveBeenCalledWith('w1', 'timeline', {
        yearLabel: 'c. 1590',
        sortYear: 1590,
        text: 'TEST event',
        certainty: 'APPROXIMATE',
      }),
    );
  });
});

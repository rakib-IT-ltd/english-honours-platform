import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { changedFields, orNull } from '../src/lib/structureRules';
import type { StructureBook, StructureTree } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getStructure: vi.fn(),
  getStructureBook: vi.fn(),
  addBook: vi.fn(),
  changeBook: vi.fn(),
  setBookStatus: vi.fn(),
  addSection: vi.fn(),
  changeSection: vi.fn(),
  setSectionStatus: vi.fn(),
  moveSection: vi.fn(),
}));
const auth = vi.hoisted(() => ({ role: 'OWNER' as 'OWNER' | 'EDITOR' }));
const nav = vi.hoisted(() => ({ push: vi.fn(), id: 'b1' as string | null }));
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
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push }),
  useSearchParams: () => ({ get: () => nav.id }),
}));

import { StructureHome } from '../src/components/admin/StructureHome';
import { StructureBookScreen } from '../src/components/admin/StructureBookScreen';

describe('structure form helpers', () => {
  it('sends only what changed, and empty text becomes none', () => {
    expect(changedFields({ a: 'x', b: null }, { a: 'x', b: 'y' })).toEqual({ b: 'y' });
    expect(orNull('  ')).toBeNull();
    expect(orNull('Test')).toBe('Test');
  });
});

// Clearly labelled TEST data only.
const tree: StructureTree = {
  courses: [
    {
      id: 'c1',
      code: 'T-101',
      titleEn: 'Test course',
      publicationStatus: 'PUBLISHED',
      books: [{ id: 'b1', titleEn: 'Test book', publicationStatus: 'DRAFT', sectionCount: 2 }],
    },
  ],
};
const section = (id: string, sequence: number) => ({
  id,
  sequence,
  titleEn: `Test section ${sequence}`,
  titleBn: null,
  subtitleEn: null,
  subtitleBn: null,
  publicationStatus: 'DRAFT' as const,
  isSample: false,
  updatedAt: '2026-01-01T00:00:00.000Z',
  unitCount: 0,
});
const book: StructureBook = {
  id: 'b1',
  courseId: 'c1',
  titleEn: 'Test book',
  titleBn: null,
  author: null,
  publisher: null,
  edition: null,
  publicationYear: null,
  description: null,
  genre: null,
  publicationStatus: 'DRAFT',
  updatedAt: '2026-01-01T00:00:00.000Z',
  course: { id: 'c1', code: 'T-101', titleEn: 'Test course', publicationStatus: 'PUBLISHED' },
  sections: [section('s1', 1), section('s2', 2)],
};

beforeEach(() => {
  auth.role = 'OWNER';
  nav.id = 'b1';
  for (const fn of Object.values(api)) fn.mockReset();
  nav.push.mockReset();
  api.getStructure.mockResolvedValue(tree);
  api.getStructureBook.mockResolvedValue(book);
});
afterEach(cleanup);

describe('structure screens', () => {
  it('lists courses read-only with their books', async () => {
    render(<StructureHome />);
    expect((await screen.findAllByText(/Test book/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/T-101/)).toBeTruthy();
    expect(screen.queryByText(/edit course/i)).toBeNull();
  });

  it('an editor sees a plain refusal and no data is requested', () => {
    auth.role = 'EDITOR';
    render(<StructureHome />);
    expect(screen.getByText(/Only the Owner/)).toBeTruthy();
    expect(api.getStructure).not.toHaveBeenCalled();
  });

  it('adds a book as a draft and opens it', async () => {
    api.addBook.mockResolvedValue({ id: 'b9' });
    render(<StructureHome />);
    await screen.findByText(/T-101/);
    fireEvent.change(screen.getByLabelText('English title'), {
      target: { value: 'Test new book' },
    });
    fireEvent.click(screen.getByText('Add as a draft'));
    await waitFor(() =>
      expect(api.addBook).toHaveBeenCalledWith('c1', { titleEn: 'Test new book' }),
    );
    expect(nav.push).toHaveBeenCalledWith('/admin/structure/book?id=b9');
  });

  it('saves only the changed book field with the version it loaded', async () => {
    api.changeBook.mockResolvedValue({});
    render(<StructureBookScreen />);
    const author = await screen.findByLabelText('Author');
    fireEvent.change(author, { target: { value: 'Test Author' } });
    fireEvent.click(screen.getByText('Save book details'));
    await waitFor(() =>
      expect(api.changeBook).toHaveBeenCalledWith(
        'b1',
        { author: 'Test Author' },
        '2026-01-01T00:00:00.000Z',
      ),
    );
  });

  it('does not call the server when nothing changed', async () => {
    render(<StructureBookScreen />);
    await screen.findByLabelText('Author');
    fireEvent.click(screen.getByText('Save book details'));
    expect(await screen.findByText('Nothing was changed.')).toBeTruthy();
    expect(api.changeBook).not.toHaveBeenCalled();
  });

  it('shows the server message when the book changed meanwhile', async () => {
    const { AdminApiError } = await import('../src/lib/adminApi');
    api.changeBook.mockRejectedValue(new AdminApiError(409, 'Someone else changed this'));
    render(<StructureBookScreen />);
    fireEvent.change(await screen.findByLabelText('Author'), {
      target: { value: 'X' },
    });
    fireEvent.click(screen.getByText('Save book details'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Someone else/);
  });

  it('moves sections; first cannot go up and last cannot go down', async () => {
    api.moveSection.mockResolvedValue({});
    render(<StructureBookScreen />);
    const up1 = (await screen.findByLabelText('Move section 1 up')) as HTMLButtonElement;
    const down2 = screen.getByLabelText('Move section 2 down') as HTMLButtonElement;
    expect(up1.disabled).toBe(true);
    expect(down2.disabled).toBe(true);
    fireEvent.click(screen.getByLabelText('Move section 1 down'));
    await waitFor(() => expect(api.moveSection).toHaveBeenCalledWith('s1', 'down'));
  });

  it('asks before changing the book status', async () => {
    api.setBookStatus.mockResolvedValue({});
    const confirm = vi.spyOn(window, 'confirm');
    render(<StructureBookScreen />);
    const select = (await screen.findByLabelText('Book status')) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: 'PUBLISHED' } });
    confirm.mockReturnValueOnce(false);
    fireEvent.click(screen.getAllByText('Change status')[0]!);
    expect(api.setBookStatus).not.toHaveBeenCalled();
    confirm.mockReturnValueOnce(true);
    fireEvent.click(screen.getAllByText('Change status')[0]!);
    await waitFor(() => expect(api.setBookStatus).toHaveBeenCalledWith('b1', 'PUBLISHED'));
    confirm.mockRestore();
  });

  it('adds a section', async () => {
    api.addSection.mockResolvedValue({ id: 's3' });
    render(<StructureBookScreen />);
    fireEvent.change(
      await screen.findByLabelText('English title', { selector: '#new-section-en' }),
      {
        target: { value: 'Test section 3' },
      },
    );
    fireEvent.click(screen.getByText('Add as a draft'));
    await waitFor(() =>
      expect(api.addSection).toHaveBeenCalledWith('b1', { titleEn: 'Test section 3' }),
    );
  });
});

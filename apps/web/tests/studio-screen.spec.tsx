import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { StudioBook, StudioCatalog } from '../src/types/studio';

const api = vi.hoisted(() => ({
  getStudioCatalog: vi.fn(),
  getStudioBook: vi.fn(),
  addStudioSection: vi.fn(),
  renameStudioSection: vi.fn(),
  reorderStudioSections: vi.fn(),
  deleteStudioSection: vi.fn(),
  saveStudioContent: vi.fn(),
  publishStudio: vi.fn(),
  unpublishStudio: vi.fn(),
  setBookStatus: vi.fn(),
  addBook: vi.fn(),
  changeBook: vi.fn(),
}));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});
vi.mock('../src/lib/studioRules', async () => {
  const real =
    await vi.importActual<typeof import('../src/lib/studioRules')>('../src/lib/studioRules');
  return { ...real, AUTOSAVE_DELAY_MS: 10, RETRY_DELAY_MS: 40 };
});
vi.mock('../src/components/admin/AdminGate', () => ({
  AdminGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
const auth = vi.hoisted(() => ({ role: 'OWNER' }));
vi.mock('../src/components/providers/AppProviders', () => ({
  useAuth: () => ({ me: { role: auth.role } }),
}));
const replace = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(''),
  useRouter: () => ({ push: vi.fn(), replace }),
}));
vi.mock('../src/components/admin/RichTextEditor', () => ({
  RichTextEditor: ({
    id,
    label,
    value,
    onChange,
    disabled,
  }: {
    id: string;
    label: string;
    value: string;
    onChange: (html: string) => void;
    disabled?: boolean;
  }) => (
    <textarea
      id={id}
      aria-label={label}
      defaultValue={value.replace(/<[^>]+>/g, '')}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value ? `<p>${event.target.value}</p>` : '')}
    />
  ),
}));

import { StudioScreen } from '../src/components/admin/StudioScreen';
import { AdminApiError } from '../src/lib/adminApi';

// Clearly labelled TEST data only: not real academic material.
const catalog: StudioCatalog = {
  syllabuses: [
    {
      id: 'sy1',
      versionLabel: 'TEST',
      isCurrent: true,
      level: 'HONOURS',
      university: { id: 'u1', nameEn: 'Test University' },
      program: { id: 'p1', nameEn: 'Test programme' },
      year: { id: 'y1', code: 'Y1', sequence: 1, nameEn: '1st Year', nameBn: null },
      session: { id: 'se1', label: '2024-2025' },
      courses: [
        {
          id: 'c1',
          code: 'T-101',
          titleEn: 'Test subject',
          publicationStatus: 'PUBLISHED',
          books: [{ id: 'b1', titleEn: 'Test book', publicationStatus: 'DRAFT' }],
        },
      ],
    },
  ],
};

const stamp = (n: number) => `2027-01-0${n}T00:00:00.000Z`;
const emptyLanguages = {
  en: { working: null, published: null },
  bn: { working: null, published: null },
};
const book = (): StudioBook => ({
  id: 'b1',
  titleEn: 'Test book',
  titleBn: null,
  publicationStatus: 'DRAFT',
  updatedAt: stamp(1),
  course: {
    id: 'c1',
    code: 'T-101',
    titleEn: 'Test subject',
    syllabusId: 'sy1',
    publicationStatus: 'PUBLISHED',
  },
  sections: [
    {
      id: 'sec1',
      sequence: 1,
      titleEn: 'First test section',
      titleBn: null,
      publicationStatus: 'DRAFT',
      updatedAt: stamp(1),
      itemId: 'i1',
      languages: emptyLanguages,
    },
    {
      id: 'sec2',
      sequence: 2,
      titleEn: 'Second test section',
      titleBn: null,
      publicationStatus: 'DRAFT',
      updatedAt: stamp(1),
      itemId: 'i2',
      languages: emptyLanguages,
    },
  ],
});

// Both sections' editors say "All changes saved" once nothing is waiting to be saved.
const allSaved = () =>
  waitFor(() => expect(screen.getAllByText('All changes saved')).toHaveLength(2));

async function open() {
  render(<StudioScreen />);
  await screen.findByLabelText('1. Level');
  fireEvent.change(screen.getByLabelText('1. Level'), { target: { value: 'HONOURS' } });
  fireEvent.change(screen.getByLabelText('4. Subject'), { target: { value: 'c1' } });
  fireEvent.change(screen.getByLabelText('5. Book'), { target: { value: 'b1' } });
  await screen.findByText('First test section', { selector: 'small, h2, h2 *' }).catch(() => null);
  await screen.findByLabelText('Section name (English)', { selector: '#title-en-sec1' });
}

const toggle = (title: string) => screen.getByRole('button', { name: title });

// Opens both test sections, the way the Owner would, so their editors are built.
async function openBoth() {
  await open();
  fireEvent.click(toggle('First test section'));
  fireEvent.click(toggle('Second test section'));
  await screen.findByLabelText('English text for First test section');
}

beforeEach(() => {
  auth.role = 'OWNER';
  api.getStudioCatalog.mockResolvedValue(catalog);
  api.getStudioBook.mockResolvedValue(book());
  api.saveStudioContent.mockResolvedValue({
    cleared: false,
    revision: { id: 'r1', status: 'DRAFT', updatedAt: stamp(2) },
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('Content Studio', () => {
  it('refuses anyone who is not the Owner', () => {
    auth.role = 'EDITOR';
    render(<StudioScreen />);
    expect(screen.getByText('Only the Owner can use the Content Studio.')).toBeTruthy();
    expect(api.getStudioCatalog).not.toHaveBeenCalled();
  });

  it('keeps each selector locked until the one before it is chosen', async () => {
    render(<StudioScreen />);
    await screen.findByLabelText('1. Level');
    expect((screen.getByLabelText('2. University') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('4. Subject') as HTMLSelectElement).disabled).toBe(true);
    expect((screen.getByLabelText('5. Book') as HTMLSelectElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('1. Level'), { target: { value: 'HONOURS' } });
    // One university and one year: both are taken for the Owner, so the subject opens straight away.
    expect((screen.getByLabelText('2. University') as HTMLSelectElement).value).toBe('u1');
    expect((screen.getByLabelText('3. Year') as HTMLSelectElement).value).toBe('y1');
    expect((screen.getByLabelText('4. Subject') as HTMLSelectElement).disabled).toBe(false);
    expect((screen.getByLabelText('5. Book') as HTMLSelectElement).disabled).toBe(true);
  });

  it('saves what is typed by itself, with the last save time, and shows it is saved', async () => {
    await openBoth();
    fireEvent.change(screen.getByLabelText('English text for First test section'), {
      target: { value: 'Test words' },
    });
    await waitFor(() =>
      expect(api.saveStudioContent).toHaveBeenCalledWith('sec1', 'en', '<p>Test words</p>', null),
    );
    await allSaved();
    // The next save starts from the time the last one returned.
    fireEvent.change(screen.getByLabelText('English text for First test section'), {
      target: { value: 'Test words again' },
    });
    await waitFor(() =>
      expect(api.saveStudioContent).toHaveBeenLastCalledWith(
        'sec1',
        'en',
        '<p>Test words again</p>',
        stamp(2),
      ),
    );
  });

  it('keeps the text and tries again when the network fails, never losing it silently', async () => {
    await openBoth();
    api.saveStudioContent.mockRejectedValueOnce(new AdminApiError(0, 'No connection'));
    const box = screen.getByLabelText('English text for First test section') as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: 'Test words' } });
    await screen.findByText(/Not saved: No connection/);
    expect(box.value).toBe('Test words');
    expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    // It retries on its own and succeeds.
    await allSaved();
    expect(api.saveStudioContent).toHaveBeenCalledTimes(2);
  });

  it('shows a server refusal and waits for the Owner instead of retrying', async () => {
    await openBoth();
    api.saveStudioContent.mockRejectedValue(new AdminApiError(409, 'Changed elsewhere'));
    fireEvent.change(screen.getByLabelText('English text for First test section'), {
      target: { value: 'Test words' },
    });
    await screen.findByText(/Not saved: Changed elsewhere/);
    await new Promise((resolve) => setTimeout(resolve, 120));
    expect(api.saveStudioContent).toHaveBeenCalledTimes(1);
  });

  it('opens the Bangla editor on demand and saves it separately', async () => {
    await openBoth();
    expect(screen.queryByLabelText('Bangla text for First test section')).toBeNull();
    const card = screen
      .getByText('Section name (English)', {
        selector: 'label[for="title-en-sec1"]',
      })
      .closest('li') as HTMLElement;
    fireEvent.click(within(card).getByRole('tab', { name: /Bangla/ }));
    fireEvent.change(await screen.findByLabelText('Bangla text for First test section'), {
      target: { value: 'পরীক্ষা' },
    });
    await waitFor(() =>
      expect(api.saveStudioContent).toHaveBeenCalledWith('sec1', 'bn', '<p>পরীক্ষা</p>', null),
    );
  });

  it('adds a section with any name', async () => {
    await open();
    api.addStudioSection.mockResolvedValue({
      id: 'sec3',
      sequence: 3,
      titleEn: 'Custom test name',
      titleBn: null,
      publicationStatus: 'DRAFT',
      updatedAt: stamp(1),
      itemId: 'i3',
    });
    fireEvent.change(screen.getByLabelText('Add a section'), {
      target: { value: 'Custom test name' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add section' }));
    await screen.findByDisplayValue('Custom test name');
    expect(api.addStudioSection).toHaveBeenCalledWith('b1', { titleEn: 'Custom test name' });
  });

  it('renames a section using its latest save time', async () => {
    await open();
    api.renameStudioSection.mockResolvedValue({ id: 'sec1', updatedAt: stamp(3) });
    const input = screen.getByLabelText('Section name (English)', { selector: '#title-en-sec1' });
    fireEvent.change(input, { target: { value: 'Renamed test section' } });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(api.renameStudioSection).toHaveBeenCalledWith(
        'sec1',
        { titleEn: 'Renamed test section', titleBn: null },
        stamp(1),
      ),
    );
  });

  it('saves a new order when a section is moved, and puts it back if that fails', async () => {
    await openBoth();
    api.reorderStudioSections.mockResolvedValueOnce({
      sections: [
        { id: 'sec2', sequence: 1, updatedAt: stamp(4) },
        { id: 'sec1', sequence: 2, updatedAt: stamp(4) },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: 'Move “Second test section” up' }));
    await waitFor(() =>
      expect(api.reorderStudioSections).toHaveBeenCalledWith('b1', ['sec2', 'sec1']),
    );
    const titles = () =>
      screen
        .getAllByLabelText('Section name (English)')
        .map((input) => (input as HTMLInputElement).value);
    await waitFor(() => expect(titles()).toEqual(['Second test section', 'First test section']));

    api.reorderStudioSections.mockRejectedValueOnce(new AdminApiError(500, 'Server trouble'));
    fireEvent.click(screen.getByRole('button', { name: 'Move “Second test section” down' }));
    await screen.findByText(/The new order was not saved: Server trouble/);
    expect(titles()).toEqual(['Second test section', 'First test section']);
  });

  it('asks before deleting and warns about what students saved', async () => {
    await open();
    fireEvent.click(toggle('First test section'));
    const card = screen
      .getByLabelText('Section name (English)', { selector: '#title-en-sec1' })
      .closest('li') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: 'Delete section' }));
    expect(
      within(card).getByText(/notes, bookmarks and reading progress students saved/),
    ).toBeTruthy();
    expect(api.deleteStudioSection).not.toHaveBeenCalled();
    api.deleteStudioSection.mockResolvedValue({ id: 'sec1' });
    fireEvent.click(within(card).getByRole('button', { name: 'Yes, delete this section' }));
    await waitFor(() => expect(api.deleteStudioSection).toHaveBeenCalledWith('sec1'));
    await waitFor(() => expect(screen.queryByDisplayValue('First test section')).toBeNull());
  });

  it('previews the whole book in the saved order with the current text', async () => {
    await openBoth();
    fireEvent.change(screen.getByLabelText('English text for Second test section'), {
      target: { value: 'Preview test words' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Preview' }));
    const preview = screen.getByLabelText('Preview');
    const headings = within(preview).getAllByRole('heading', { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual([
      'First test section',
      'Second test section',
    ]);
    expect(within(preview).getByText('Preview test words')).toBeTruthy();
    expect(within(preview).getByText(/Nothing written here yet/)).toBeTruthy();
    fireEvent.click(within(preview).getByRole('button', { name: /Back to editing/ }));
    expect(screen.queryByLabelText('Preview')).toBeNull();
  });

  it('publishes only after confirmation, saving first and making the book visible', async () => {
    await openBoth();
    api.setBookStatus.mockResolvedValue({});
    api.publishStudio.mockResolvedValue({
      revisionsPublished: 1,
      sectionsShown: 1,
      sectionsEmpty: 1,
    });
    fireEvent.change(screen.getByLabelText('English text for First test section'), {
      target: { value: 'Test words' },
    });
    await allSaved();
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    expect(api.publishStudio).not.toHaveBeenCalled();
    expect(screen.getByText(/it will be made visible too/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Yes, publish' }));
    await waitFor(() => expect(api.publishStudio).toHaveBeenCalledWith('b1'));
    expect(api.setBookStatus).toHaveBeenCalledWith('b1', 'PUBLISHED');
    await screen.findByText(/1 section\(s\) are now visible to students; 1 empty/);
  });

  it('shows the reason when publishing is refused', async () => {
    await openBoth();
    api.publishStudio.mockRejectedValue(new AdminApiError(409, 'There is nothing to publish yet'));
    api.setBookStatus.mockResolvedValue({});
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Yes, publish' }));
    await screen.findByText('There is nothing to publish yet');
  });

  it('renames the book, using its latest save time, and shows the new name in the list', async () => {
    await open();
    api.changeBook.mockResolvedValue({ updatedAt: stamp(5) });
    fireEvent.change(screen.getByLabelText('Book name (English)'), {
      target: { value: 'Renamed test book' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save book name' }));
    await waitFor(() =>
      expect(api.changeBook).toHaveBeenCalledWith(
        'b1',
        { titleEn: 'Renamed test book', titleBn: null },
        stamp(1),
      ),
    );
    await screen.findByText('The book name is saved.');
    expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('Renamed test book');
    expect(screen.getByRole('option', { name: 'Renamed test book' })).toBeTruthy();
  });

  it('retries a book rename once with the fresh save time when it went stale', async () => {
    await open();
    api.changeBook
      .mockRejectedValueOnce(new AdminApiError(409, 'changed meanwhile'))
      .mockResolvedValueOnce({ updatedAt: stamp(6) });
    api.getStudioBook.mockResolvedValue({ ...book(), updatedAt: stamp(4) });
    fireEvent.change(screen.getByLabelText('Book name (English)'), { target: { value: 'Again' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save book name' }));
    await waitFor(() =>
      expect(api.changeBook).toHaveBeenLastCalledWith(
        'b1',
        { titleEn: 'Again', titleBn: null },
        stamp(4),
      ),
    );
  });

  it('starts with every section closed and opens each one on its own', async () => {
    await open();
    const first = toggle('First test section');
    const second = toggle('Second test section');
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('false');
    // Closed sections have not even built their editors.
    expect(screen.queryByLabelText('English text for First test section')).toBeNull();

    fireEvent.click(first);
    fireEvent.click(second);
    expect(first.getAttribute('aria-expanded')).toBe('true');
    // Opening the second did not close the first.
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByLabelText('English text for First test section')).toBeTruthy();
    expect(screen.getByLabelText('English text for Second test section')).toBeTruthy();

    // Closing the first leaves the second open.
    fireEvent.click(first);
    expect(first.getAttribute('aria-expanded')).toBe('false');
    expect(second.getAttribute('aria-expanded')).toBe('true');
    expect(document.getElementById('studio-body-sec1')?.hasAttribute('hidden')).toBe(true);
    expect(document.getElementById('studio-body-sec2')?.hasAttribute('hidden')).toBe(false);
  });

  it('keeps the text, saved or not, when a section is closed and opened again', async () => {
    await open();
    fireEvent.click(toggle('First test section'));
    const box = screen.getByLabelText('English text for First test section') as HTMLTextAreaElement;
    // A save that never finishes: the text stays unsaved while the section is closed.
    api.saveStudioContent.mockImplementation(() => new Promise(() => {}));
    fireEvent.change(box, { target: { value: 'Unsaved test words' } });
    fireEvent.click(toggle('First test section'));
    expect(screen.getByText('Saving…')).toBeTruthy(); // the closed heading still says so
    fireEvent.click(toggle('First test section'));
    expect(
      (screen.getByLabelText('English text for First test section') as HTMLTextAreaElement).value,
    ).toBe('Unsaved test words');
    expect(screen.getByLabelText('English text for First test section')).toBe(box);
  });

  it('opens a newly added section straight away', async () => {
    await open();
    api.addStudioSection.mockResolvedValue({
      id: 'sec3',
      sequence: 3,
      titleEn: 'Fresh test section',
      titleBn: null,
      publicationStatus: 'DRAFT',
      updatedAt: stamp(1),
      itemId: 'i3',
    });
    fireEvent.change(screen.getByLabelText('Add a section'), {
      target: { value: 'Fresh test section' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add section' }));
    await screen.findByLabelText('English text for Fresh test section');
    expect(toggle('Fresh test section').getAttribute('aria-expanded')).toBe('true');
  });
});

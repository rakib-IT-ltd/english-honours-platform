import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { AdminSection, Revision } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getSection: vi.fn(),
  getHistory: vi.fn(),
  saveDraft: vi.fn(),
  act: vi.fn(),
  createUnit: vi.fn(),
  getWorkspace: vi.fn(),
}));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});
vi.mock('../src/components/admin/AdminGate', () => ({
  AdminGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('../src/components/providers/AppProviders', () => ({
  useAuth: () => ({ me: { role: 'EDITOR' } }),
}));
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams('section=s1&item=u1&lang=en'),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

// The formatting editor has its own tests (rich-text-editor.spec.tsx); here a plain box stands in
// for it so these tests stay about saving, locking and submitting.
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
      onChange={(event) => onChange(`<p>${event.target.value}</p>`)}
    />
  ),
}));

import { UnitEditor } from '../src/components/admin/UnitEditor';
import { AdminApiError } from '../src/lib/adminApi';

// Clearly labelled TEST data only: not real academic material.
const revision = (over: Partial<Revision>): Revision => ({
  id: 'r1',
  itemId: 'u1',
  language: 'en',
  versionNumber: 1,
  status: 'DRAFT',
  text: 'Test draft text',
  note: null,
  origin: 'HUMAN',
  authorId: 'me',
  lastEditedById: 'me',
  reviewComment: null,
  reviewerName: null,
  submittedAt: null,
  publishedAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  ...over,
});

function section(working: Revision | null, published: Revision | null = null): AdminSection {
  return {
    id: 's1',
    bookId: 'b1',
    sequence: 1,
    titleEn: 'Test section',
    titleBn: null,
    publicationStatus: 'PUBLISHED',
    contentUpdatedAt: null,
    units: [
      {
        id: 'u1',
        kind: 'SUMMARY',
        sequence: 1,
        archivedAt: null,
        supportsItemId: null,
        languages: {
          en: { published, working },
          bn: { published: null, working: null },
        },
      },
    ],
  };
}

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getHistory.mockResolvedValue([]);
});
afterEach(cleanup);

const box = () => screen.findByLabelText(/Summary/);

describe('the unit editor', () => {
  it('saves a draft with the updatedAt it loaded, so a stale copy cannot overwrite', async () => {
    api.getSection.mockResolvedValue(section(revision({})));
    api.saveDraft.mockResolvedValue(revision({ text: 'Changed' }));
    render(<UnitEditor />);
    fireEvent.change(await box(), { target: { value: 'Changed' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(api.saveDraft).toHaveBeenCalled());
    expect(api.saveDraft).toHaveBeenCalledWith('u1', 'en', {
      html: '<p>Changed</p>',
      note: null,
      example: null,
      expectedUpdatedAt: '2026-01-02T00:00:00.000Z',
    });
  });

  it('shows the server explanation when someone else changed the draft', async () => {
    api.getSection.mockResolvedValue(section(revision({})));
    api.saveDraft.mockRejectedValue(
      new AdminApiError(409, 'Someone else changed this draft. Reload.'),
    );
    render(<UnitEditor />);
    fireEvent.change(await box(), { target: { value: 'Mine' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Someone else changed this draft',
    );
  });

  it('saves and then submits when there are unsaved changes', async () => {
    api.getSection.mockResolvedValue(section(revision({})));
    api.saveDraft.mockResolvedValue(revision({ text: 'Final' }));
    api.act.mockResolvedValue(revision({ status: 'SUBMITTED' }));
    render(<UnitEditor />);
    fireEvent.change(await box(), { target: { value: 'Final' } });
    fireEvent.click(screen.getByRole('button', { name: 'Submit for review' }));
    await waitFor(() => expect(api.act).toHaveBeenCalledWith('r1', 'submit'));
    expect(api.saveDraft).toHaveBeenCalledTimes(1);
  });

  it('cannot submit an empty draft', async () => {
    api.getSection.mockResolvedValue(section(null));
    render(<UnitEditor />);
    await box();
    expect(
      (screen.getByRole('button', { name: 'Submit for review' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('locks the text once submitted and offers to take it back', async () => {
    api.getSection.mockResolvedValue(section(revision({ status: 'SUBMITTED' })));
    render(<UnitEditor />);
    expect(((await box()) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole('button', { name: 'Save draft' })).toBeNull();
    expect(
      (screen.getByRole('button', { name: 'Take back to draft' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("shows the Owner's reason when a version was sent back", async () => {
    api.getSection.mockResolvedValue(
      section(
        revision({
          status: 'REJECTED',
          reviewComment: 'Please add the date',
          reviewerName: 'Owner',
        }),
      ),
    );
    render(<UnitEditor />);
    expect((await screen.findByRole('note')).textContent).toContain('Please add the date');
    expect((screen.getByRole('button', { name: 'Edit again' }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('has no publish or approve button anywhere', async () => {
    api.getSection.mockResolvedValue(section(revision({ status: 'APPROVED' })));
    render(<UnitEditor />);
    await box();
    expect(screen.queryByRole('button', { name: /publish|approve/i })).toBeNull();
  });
});

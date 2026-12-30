import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render as plainRender, screen, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import type { AdminSection, Revision } from '../src/types/admin';

const api = vi.hoisted(() => ({
  getSection: vi.fn(),
  saveDraft: vi.fn(),
  act: vi.fn(),
  decide: vi.fn(),
  createUnit: vi.fn(),
  setQuestionType: vi.fn(),
}));
vi.mock('../src/lib/adminApi', async () => {
  const real = await vi.importActual<typeof import('../src/lib/adminApi')>('../src/lib/adminApi');
  return { ...real, ...api };
});
// The formatting editor has its own tests; a plain box stands in for it here.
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

import { OwnerEditPanel } from '../src/components/study/OwnerEditPanel';
import { AppProviders } from '../src/components/providers/AppProviders';

const render = (ui: ReactElement) => plainRender(<AppProviders>{ui}</AppProviders>);

// Clearly labelled TEST data only: not real academic material.
const revision = (over: Partial<Revision>): Revision => ({
  id: 'r1',
  itemId: 'u1',
  language: 'en',
  versionNumber: 1,
  status: 'PUBLISHED',
  text: 'Test published text',
  note: null,
  origin: 'HUMAN',
  authorId: 'me',
  lastEditedById: 'me',
  reviewComment: null,
  reviewerName: null,
  submittedAt: null,
  publishedAt: '2026-01-01T00:00:00.000Z',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  ...over,
});

const section = (working: Revision | null): AdminSection => ({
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
        en: { published: revision({}), working },
        bn: { published: null, working: null },
      },
    },
  ],
});

beforeEach(() => {
  Object.values(api).forEach((mock) => mock.mockReset());
  api.getSection.mockResolvedValue(section(null));
});
afterEach(cleanup);

const setup = () => {
  const onClose = vi.fn();
  const onPublished = vi.fn();
  render(
    <OwnerEditPanel sectionId="s1" kind="SUMMARY" onClose={onClose} onPublished={onPublished} />,
  );
  return { onClose, onPublished };
};
const type = async (value: string) =>
  fireEvent.change(await screen.findByLabelText(/Summary/, { selector: '#owner-u1\\:en-text' }), {
    target: { value },
  });

describe('the Owner editing a study page in place', () => {
  it('opens with the published text', async () => {
    setup();
    const box = (await screen.findByLabelText(/Summary/, {
      selector: '#owner-u1\\:en-text',
    })) as HTMLTextAreaElement;
    expect(box.value).toBe('Test published text');
  });

  it('keeps "Save changes" private: a draft is saved and nothing is published', async () => {
    api.saveDraft.mockResolvedValue(revision({ status: 'DRAFT' }));
    setup();
    await type('Changed');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.saveDraft).toHaveBeenCalled());
    expect(api.saveDraft).toHaveBeenCalledWith('u1', 'en', {
      html: '<p>Changed</p>',
      note: null,
      example: null,
      expectedUpdatedAt: null,
    });
    expect(api.act).not.toHaveBeenCalled();
    expect(api.decide).not.toHaveBeenCalled();
  });

  it('"Save and publish" saves, submits and approves in one go', async () => {
    api.saveDraft.mockResolvedValue(revision({ id: 'r2', status: 'DRAFT' }));
    api.act.mockResolvedValue(revision({ id: 'r2', status: 'SUBMITTED' }));
    api.decide.mockResolvedValue(revision({ id: 'r2' }));
    const { onPublished } = setup();
    await type('Changed');
    fireEvent.click(screen.getByRole('button', { name: 'Save and publish' }));
    await waitFor(() => expect(onPublished).toHaveBeenCalled());
    expect(api.act).toHaveBeenCalledWith('r2', 'submit');
    expect(api.decide).toHaveBeenCalledWith('r2', 'approve-and-publish', null);
  });

  it('updates the existing draft instead of creating another one', async () => {
    api.getSection.mockResolvedValue(
      section(revision({ id: 'r9', status: 'DRAFT', text: 'Test draft' })),
    );
    api.saveDraft.mockResolvedValue(revision({ id: 'r9', status: 'DRAFT' }));
    setup();
    await type('Again');
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.saveDraft).toHaveBeenCalled());
    expect(api.saveDraft.mock.calls[0]?.[2].expectedUpdatedAt).toBe('2026-01-02T00:00:00.000Z');
  });

  it('shows the server message and does not close when saving fails', async () => {
    const { AdminApiError } = await import('../src/lib/adminApi');
    api.saveDraft.mockRejectedValue(new AdminApiError(403, 'Not allowed'));
    const { onPublished } = setup();
    await type('Changed');
    fireEvent.click(screen.getByRole('button', { name: 'Save and publish' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Not allowed');
    expect(onPublished).not.toHaveBeenCalled();
  });

  it('asks before throwing changes away, and closes at once when there are none', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { onClose } = setup();
    await screen.findByRole('button', { name: 'Cancel' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(confirm).not.toHaveBeenCalled();

    await type('Changed');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('does not let a version that is waiting in review be edited here', async () => {
    api.getSection.mockResolvedValue(section(revision({ id: 'r5', status: 'SUBMITTED' })));
    setup();
    expect(await screen.findByText(/waiting in review/)).toBeTruthy();
    expect(screen.queryByLabelText(/Summary/, { selector: '#owner-u1\\:en-text' })).toBeNull();
  });
});

describe('adding a part from the study page', () => {
  it('creates a new part and publishes it, for a resource that has nothing yet', async () => {
    api.getSection.mockResolvedValue({ ...section(null), units: [] });
    api.createUnit.mockResolvedValue({
      itemId: 'u9',
      sequence: 1,
      revision: revision({ id: 'r9', itemId: 'u9', status: 'DRAFT' }),
    });
    api.act.mockResolvedValue(revision({ id: 'r9', status: 'SUBMITTED' }));
    api.decide.mockResolvedValue(revision({ id: 'r9' }));
    const { onPublished } = setup();
    // with nothing there yet, the new-part box is already open
    const box = await screen.findByLabelText(/Summary/, { selector: '#owner-new-text' });
    fireEvent.change(box, { target: { value: 'Brand new' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save and publish' }));
    await waitFor(() => expect(onPublished).toHaveBeenCalled());
    expect(api.createUnit).toHaveBeenCalledWith('s1', {
      kind: 'SUMMARY',
      language: 'en',
      html: '<p>Brand new</p>',
      note: null,
      example: null,
    });
    expect(api.act).toHaveBeenCalledWith('r9', 'submit');
    expect(api.decide).toHaveBeenCalledWith('r9', 'approve-and-publish', null);
  });

  it('saves a new part as a private draft without publishing it', async () => {
    api.createUnit.mockResolvedValue({
      itemId: 'u9',
      sequence: 2,
      revision: revision({ id: 'r9', status: 'DRAFT' }),
    });
    setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a part' }));
    fireEvent.change(await screen.findByLabelText(/Summary/, { selector: '#owner-new-text' }), {
      target: { value: 'Another' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.createUnit).toHaveBeenCalled());
    expect(api.act).not.toHaveBeenCalled();
    expect(api.decide).not.toHaveBeenCalled();
  });

  it('does not create an empty part', async () => {
    api.getSection.mockResolvedValue({ ...section(null), units: [] });
    setup();
    await screen.findByLabelText(/Summary/, { selector: '#owner-new-text' });
    fireEvent.click(screen.getByRole('button', { name: 'Save and publish' }));
    expect(await screen.findByText('Nothing to save.')).toBeTruthy();
    expect(api.createUnit).not.toHaveBeenCalled();
  });
});

describe('questions in three groups', () => {
  const qa = (type: 'BRIEF' | 'SHORT' | 'BROAD' | null): AdminSection => ({
    ...section(null),
    units: [
      {
        id: 'q1',
        kind: 'QUESTION_ANSWER',
        sequence: 1,
        archivedAt: null,
        supportsItemId: null,
        questionType: type,
        languages: {
          en: {
            published: revision({ itemId: 'q1', text: 'Test question?', note: 'Test answer' }),
            working: null,
          },
          bn: { published: null, working: null },
        },
      },
    ],
  });
  const setupQa = () => {
    render(
      <OwnerEditPanel
        sectionId="s1"
        kind="QUESTION_ANSWER"
        onClose={vi.fn()}
        onPublished={vi.fn()}
      />,
    );
  };

  it('adds a new brief question with its type', async () => {
    api.getSection.mockResolvedValue(qa('BROAD'));
    api.createUnit.mockResolvedValue({
      itemId: 'q9',
      sequence: 2,
      revision: revision({ id: 'r9', itemId: 'q9', status: 'DRAFT' }),
    });
    setupQa();
    fireEvent.click(await screen.findByRole('button', { name: 'Add a brief question' }));
    fireEvent.change(await screen.findByLabelText(/Question/, { selector: '#owner-new-text' }), {
      target: { value: 'New test question?' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.createUnit).toHaveBeenCalled());
    expect(api.createUnit.mock.calls[0]?.[1]).toMatchObject({
      kind: 'QUESTION_ANSWER',
      questionType: 'BRIEF',
    });
  });

  it('sorts an existing question into a group', async () => {
    api.getSection.mockResolvedValue(qa(null));
    api.setQuestionType.mockResolvedValue({ itemId: 'q1', questionType: 'SHORT' });
    setupQa();
    fireEvent.change(await screen.findByLabelText('Question type'), { target: { value: 'SHORT' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(api.setQuestionType).toHaveBeenCalledWith('q1', 'SHORT'));
    expect(api.saveDraft).not.toHaveBeenCalled();
  });

  it('lists the existing questions under their group heading', async () => {
    api.getSection.mockResolvedValue(qa('BROAD'));
    setupQa();
    expect(await screen.findByRole('heading', { name: 'Broad questions' })).toBeTruthy();
  });
});

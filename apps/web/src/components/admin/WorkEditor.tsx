'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAction } from '../../hooks/useAction';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  changeWriterWork,
  deleteWriterWork,
  getWriterWork,
  saveWriterWorkSection,
  setWriterWorkStatus,
} from '../../lib/adminApi';
import {
  CERTAINTY_LABELS,
  GENRE_LABELS,
  WORK_SECTION_LABELS,
  orEmpty,
  yearOrNull,
} from '../../lib/writerRules';
import { OwnerOnly } from './OwnerOnly';
import { RichTextEditor } from './RichTextEditor';

type Work = Awaited<ReturnType<typeof getWriterWork>>;

function Sections({ work, reload }: { work: Work; reload: () => void }) {
  const [key, setKey] = useState('introduction');
  const html = (k: string) => work.sections.find((row) => row.key === k)?.html ?? '';
  const [value, setValue] = useState(html('introduction'));
  const { busy, error, done, run } = useAction();
  return (
    <div>
      <div className="admin-tabs" role="group" aria-label="Page sections">
        {Object.entries(WORK_SECTION_LABELS).map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={k === key ? 'is-active' : ''}
            aria-pressed={k === key}
            onClick={() => {
              setKey(k);
              setValue(html(k));
            }}
          >
            {label}
            {html(k) ? ' ✓' : ''}
          </button>
        ))}
      </div>
      <RichTextEditor
        key={key}
        id={`work-section-${key}`}
        language="en"
        label={WORK_SECTION_LABELS[key] ?? key}
        value={value}
        disabled={busy}
        onChange={setValue}
      />
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      {done ? <p role="status">{done}</p> : null}
      <button
        type="button"
        className="admin-button"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            await saveWriterWorkSection(work.id, key, value);
            reload();
          }, 'Saved.')
        }
      >
        Save this section
      </button>
    </div>
  );
}

function Editor({ work, reload }: { work: Work; reload: () => void }) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: work.title,
    genre: work.genre,
    publicationInfo: orEmpty(work.publicationInfo),
    yearSort: work.yearSort === null ? '' : String(work.yearSort),
    certainty: work.certainty,
    summary: orEmpty(work.summary),
    bookId: orEmpty(work.bookId),
  });
  const [formError, setFormError] = useState<string | null>(null);
  const { busy, error, done, run } = useAction();
  const published = work.status === 'PUBLISHED';
  const field = (key: 'title' | 'publicationInfo' | 'bookId', label: string) => (
    <div className="admin-field">
      <label htmlFor={`work-${key}`}>{label}</label>
      <input
        id={`work-${key}`}
        value={form[key]}
        disabled={busy}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      />
    </div>
  );
  function save(event: React.FormEvent) {
    event.preventDefault();
    const yearSort = yearOrNull(form.yearSort);
    if (yearSort === undefined) {
      setFormError('The year must be a whole number, or empty.');
      return;
    }
    setFormError(null);
    void run(async () => {
      await changeWriterWork(work.id, { ...form, yearSort });
      reload();
    }, 'Saved.');
  }
  return (
    <>
      <p>
        <Link href={`/admin/writers/edit?id=${encodeURIComponent(work.writerId)}`}>
          ← {work.writerName}
        </Link>
      </p>
      <h2>{work.title}</h2>
      <div className="admin-live">
        <p>
          Status:{' '}
          <span className={`admin-badge admin-badge-${work.status.toLowerCase()}`}>
            {published ? 'Published' : 'Draft'}
          </span>{' '}
          {!published ? (
            <span className="admin-note">
              A work needs its Introduction before it can be published.
            </span>
          ) : null}
        </p>
        <div className="admin-actions">
          <button
            type="button"
            className="admin-button admin-primary"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await setWriterWorkStatus(work.id, !published);
                reload();
              })
            }
          >
            {published ? 'Unpublish' : 'Publish this work'}
          </button>
          {!published ? (
            <button
              type="button"
              className="admin-button admin-danger"
              disabled={busy}
              onClick={() => {
                if (!window.confirm(`Delete “${work.title}”?`)) return;
                void run(async () => {
                  await deleteWriterWork(work.id);
                  router.push(`/admin/writers/edit?id=${encodeURIComponent(work.writerId)}`);
                });
              }}
            >
              Delete this draft
            </button>
          ) : null}
        </div>
      </div>
      <form onSubmit={save}>
        {field('title', 'Title')}
        <div className="admin-field">
          <label htmlFor="work-genre">Kind</label>
          <select
            id="work-genre"
            value={form.genre}
            disabled={busy}
            onChange={(event) => setForm({ ...form, genre: event.target.value })}
          >
            {Object.entries(GENRE_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        {field('publicationInfo', 'Publication information (as documented)')}
        <div className="admin-row">
          <div className="admin-field">
            <label htmlFor="work-year">Year (for ordering)</label>
            <input
              id="work-year"
              value={form.yearSort}
              disabled={busy}
              onChange={(event) => setForm({ ...form, yearSort: event.target.value })}
            />
          </div>
          <div className="admin-field">
            <label htmlFor="work-certainty">How sure is the date?</label>
            <select
              id="work-certainty"
              value={form.certainty}
              disabled={busy}
              onChange={(event) =>
                setForm({ ...form, certainty: event.target.value as typeof form.certainty })
              }
            >
              {Object.entries(CERTAINTY_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="admin-field">
          <label htmlFor="work-summary">One-paragraph summary</label>
          <textarea
            id="work-summary"
            rows={3}
            value={form.summary}
            disabled={busy}
            onChange={(event) => setForm({ ...form, summary: event.target.value })}
          />
        </div>
        {field('bookId', 'Link to an existing library book (its id, optional)')}
        {formError || error ? (
          <p role="alert" className="admin-error">
            {formError ?? error}
          </p>
        ) : null}
        {done ? <p role="status">{done}</p> : null}
        <button type="submit" className="admin-button" disabled={busy}>
          Save details
        </button>
      </form>
      <h3>Page sections</h3>
      <Sections work={work} reload={reload} />
    </>
  );
}

function Load({ id }: { id: string }) {
  const { state, reload } = useAdminLoad(`writer-work-${id}`, () => getWriterWork(id));
  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert">
        {state.error.message}{' '}
        <button type="button" className="admin-link-button" onClick={reload}>
          Try again
        </button>
      </p>
    );
  }
  return <Editor key={`${state.data.id}-${state.data.status}`} work={state.data} reload={reload} />;
}

export function WorkEditor() {
  const id = useSearchParams().get('id');
  return <OwnerOnly title="Work">{id ? <Load id={id} /> : <p>No work was chosen.</p>}</OwnerOnly>;
}

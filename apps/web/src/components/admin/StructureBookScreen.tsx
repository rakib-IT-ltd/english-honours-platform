'use client';

import { BackLink } from '../ui/BackLink';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  AdminApiError,
  addSection,
  changeBook,
  changeSection,
  getStructureBook,
  moveSection,
  setBookStatus,
  setSectionStatus,
} from '../../lib/adminApi';
import {
  PUBLICATION_LABELS,
  PUBLICATION_ORDER,
  changedFields,
  orNull,
} from '../../lib/structureRules';
import type {
  BookDetails,
  PublicationStatus,
  SectionDetails,
  StructureBook,
  StructureSection,
} from '../../types/admin';
import { AdminGate } from './AdminGate';
import { useAuth } from '../providers/AppProviders';

const problem = (error: unknown) =>
  error instanceof AdminApiError ? error.message : 'Something went wrong';

function Feedback({ error, message }: { error: string | null; message: string | null }) {
  return (
    <>
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}
    </>
  );
}

function StatusControl({
  label,
  current,
  onSet,
  warning,
}: {
  label: string;
  current: PublicationStatus;
  onSet: (status: PublicationStatus) => Promise<void>;
  warning: string;
}) {
  const [next, setNext] = useState<PublicationStatus>(current);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <div className="admin-row">
        <div className="admin-field">
          <label htmlFor={`status-${label}`}>{label}</label>
          <select
            id={`status-${label}`}
            value={next}
            disabled={busy}
            onChange={(event) => setNext(event.target.value as PublicationStatus)}
          >
            {PUBLICATION_ORDER.map((status) => (
              <option key={status} value={status}>
                {PUBLICATION_LABELS[status]}
              </option>
            ))}
          </select>
        </div>
        <div className="admin-field">
          <span aria-hidden="true">&nbsp;</span>
          <button
            type="button"
            className="admin-button"
            disabled={busy || next === current}
            onClick={() => {
              if (!window.confirm(`${warning}\n\nChange to: ${PUBLICATION_LABELS[next]}?`)) return;
              setBusy(true);
              setError(null);
              onSet(next)
                .catch((failure: unknown) => setError(problem(failure)))
                .finally(() => setBusy(false));
            }}
          >
            Change status
          </button>
        </div>
      </div>
      <Feedback error={error} message={null} />
    </div>
  );
}

function BookForm({ book, onSaved }: { book: StructureBook; onSaved: () => void }) {
  const original: BookDetails = {
    titleEn: book.titleEn,
    titleBn: book.titleBn,
    author: book.author,
    publisher: book.publisher,
    edition: book.edition,
    publicationYear: book.publicationYear,
    description: book.description,
    genre: book.genre,
  };
  const [form, setForm] = useState({
    titleEn: book.titleEn,
    titleBn: book.titleBn ?? '',
    author: book.author ?? '',
    publisher: book.publisher ?? '',
    edition: book.edition ?? '',
    publicationYear: book.publicationYear === null ? '' : String(book.publicationYear),
    description: book.description ?? '',
    genre: book.genre ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const text = (key: keyof typeof form, label: string, area = false) => (
    <div className="admin-field">
      <label htmlFor={`book-${key}`}>{label}</label>
      {area ? (
        <textarea
          id={`book-${key}`}
          rows={4}
          value={form[key]}
          disabled={busy}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      ) : (
        <input
          id={`book-${key}`}
          type="text"
          value={form[key]}
          disabled={busy}
          onChange={(event) => setForm({ ...form, [key]: event.target.value })}
        />
      )}
    </div>
  );

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    const year = form.publicationYear.trim();
    if (year !== '' && !/^\d{4}$/.test(year)) {
      setError('The year must be four digits, or empty.');
      return;
    }
    const current: BookDetails = {
      titleEn: form.titleEn.trim(),
      titleBn: orNull(form.titleBn),
      author: orNull(form.author),
      publisher: orNull(form.publisher),
      edition: orNull(form.edition),
      publicationYear: year === '' ? null : Number(year),
      description: orNull(form.description),
      genre: orNull(form.genre),
    };
    const changes = changedFields(original, current);
    if (Object.keys(changes).length === 0) {
      setMessage('Nothing was changed.');
      return;
    }
    setBusy(true);
    try {
      await changeBook(book.id, changes, book.updatedAt);
      setMessage('Saved.');
      onSaved();
    } catch (failure) {
      setError(problem(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      {text('titleEn', 'English title')}
      {text('titleBn', 'Bangla title')}
      {text('author', 'Author')}
      {text('publisher', 'Publisher')}
      {text('edition', 'Edition')}
      {text('publicationYear', 'Year of publication')}
      {text('genre', 'Kind (shown in the study centre, e.g. Essay / Prose)')}
      {text('description', 'Description', true)}
      <Feedback error={error} message={message} />
      <button type="submit" className="admin-button admin-primary" disabled={busy}>
        Save book details
      </button>
    </form>
  );
}

function SectionRow({
  section,
  first,
  last,
  onChanged,
}: {
  section: StructureSection;
  first: boolean;
  last: boolean;
  onChanged: () => void;
}) {
  const [form, setForm] = useState({
    titleEn: section.titleEn,
    titleBn: section.titleBn ?? '',
    subtitleEn: section.subtitleEn ?? '',
    subtitleBn: section.subtitleBn ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function run(work: () => Promise<unknown>, done: string | null) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await work();
      if (done) setMessage(done);
      onChanged();
    } catch (failure) {
      setError(problem(failure));
    } finally {
      setBusy(false);
    }
  }

  const box = (key: keyof typeof form, label: string) => (
    <div className="admin-field">
      <label htmlFor={`s-${section.id}-${key}`}>{label}</label>
      <input
        id={`s-${section.id}-${key}`}
        type="text"
        value={form[key]}
        disabled={busy}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      />
    </div>
  );

  return (
    <li>
      <div className="admin-unit-head">
        <strong>
          {section.sequence}. {section.titleEn}
        </strong>
        <span className="admin-note">
          {section.unitCount} part(s) · {PUBLICATION_LABELS[section.publicationStatus]}
          {section.isSample ? ' · development sample' : ''}
        </span>
      </div>
      <div className="admin-actions">
        <button
          type="button"
          className="admin-button"
          aria-label={`Move section ${section.sequence} up`}
          disabled={busy || first}
          onClick={() => void run(() => moveSection(section.id, 'up'), null)}
        >
          ↑ Up
        </button>
        <button
          type="button"
          className="admin-button"
          aria-label={`Move section ${section.sequence} down`}
          disabled={busy || last}
          onClick={() => void run(() => moveSection(section.id, 'down'), null)}
        >
          ↓ Down
        </button>
        <Link className="admin-button" href={`/admin/section?id=${encodeURIComponent(section.id)}`}>
          Study material
        </Link>
      </div>
      <details className="admin-add">
        <summary>Titles and status</summary>
        {box('titleEn', 'English title')}
        {box('titleBn', 'Bangla title')}
        {box('subtitleEn', 'English subtitle')}
        {box('subtitleBn', 'Bangla subtitle')}
        <button
          type="button"
          className="admin-button"
          disabled={busy}
          onClick={() => {
            const original: SectionDetails = {
              titleEn: section.titleEn,
              titleBn: section.titleBn,
              subtitleEn: section.subtitleEn,
              subtitleBn: section.subtitleBn,
            };
            const changes = changedFields(original, {
              titleEn: form.titleEn.trim(),
              titleBn: orNull(form.titleBn),
              subtitleEn: orNull(form.subtitleEn),
              subtitleBn: orNull(form.subtitleBn),
            });
            if (Object.keys(changes).length === 0) {
              setMessage('Nothing was changed.');
              return;
            }
            void run(() => changeSection(section.id, changes, section.updatedAt), 'Saved.');
          }}
        >
          Save titles
        </button>
        <StatusControl
          label={`Section ${section.sequence} status`}
          current={section.publicationStatus}
          warning="Students see a section only when it, its book and its course are all published."
          onSet={async (status) => {
            await setSectionStatus(section.id, status);
            onChanged();
          }}
        />
        <Feedback error={error} message={message} />
      </details>
    </li>
  );
}

function AddSection({ bookId, onDone }: { bookId: string; onDone: () => void }) {
  const [titleEn, setTitleEn] = useState('');
  const [titleBn, setTitleBn] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await addSection(bookId, { titleEn, ...(titleBn.trim() ? { titleBn } : {}) });
      setTitleEn('');
      setTitleBn('');
      onDone();
    } catch (failure) {
      setError(problem(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="admin-add">
      <summary>Add a section at the end</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-field">
          <label htmlFor="new-section-en">English title</label>
          <input
            id="new-section-en"
            type="text"
            required
            value={titleEn}
            disabled={busy}
            onChange={(event) => setTitleEn(event.target.value)}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="new-section-bn">Bangla title (optional)</label>
          <input
            id="new-section-bn"
            type="text"
            value={titleBn}
            disabled={busy}
            onChange={(event) => setTitleBn(event.target.value)}
          />
        </div>
        <Feedback error={error} message={null} />
        <button type="submit" className="admin-button" disabled={busy}>
          Add as a draft
        </button>
      </form>
    </details>
  );
}

function BookScreen({ bookId }: { bookId: string }) {
  const { state, reload } = useAdminLoad(`structure-book:${bookId}`, () =>
    getStructureBook(bookId),
  );
  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert">
        {state.error.message} <Link href="/admin/structure">Back</Link>
      </p>
    );
  }
  const book = state.data;
  return (
    <>
      <p className="back-button-row">
        <BackLink href="/admin/structure">All books</BackLink>
      </p>
      <h2>{book.titleEn}</h2>
      <p className="admin-note">
        Course {book.course.code} — {book.course.titleEn} (read-only, from the official syllabus).{' '}
        {book.course.publicationStatus !== 'PUBLISHED'
          ? 'The course is not published, so students cannot see this book yet.'
          : null}
      </p>
      <BookForm key={book.updatedAt} book={book} onSaved={reload} />
      <StatusControl
        key={`status-${book.publicationStatus}`}
        label="Book status"
        current={book.publicationStatus}
        warning="Students see a book only when it and its course are published. Its sections also need to be published."
        onSet={async (status) => {
          await setBookStatus(book.id, status);
          reload();
        }}
      />
      <h2>Sections</h2>
      {book.sections.length === 0 ? <p>No sections yet.</p> : null}
      <ul className="admin-units">
        {book.sections.map((section, index) => (
          <SectionRow
            key={`${section.id}:${section.updatedAt}:${section.sequence}`}
            section={section}
            first={index === 0}
            last={index === book.sections.length - 1}
            onChanged={reload}
          />
        ))}
      </ul>
      <AddSection bookId={book.id} onDone={reload} />
    </>
  );
}

export function StructureBookScreen() {
  const { me } = useAuth();
  const id = useSearchParams().get('id');
  return (
    <AdminGate title="Books and sections">
      {me?.role !== 'OWNER' ? (
        <p>Only the Owner edits the structure.</p>
      ) : id ? (
        <BookScreen bookId={id} />
      ) : (
        <p>
          No book chosen. <Link href="/admin/structure">Go back</Link>.
        </p>
      )}
    </AdminGate>
  );
}

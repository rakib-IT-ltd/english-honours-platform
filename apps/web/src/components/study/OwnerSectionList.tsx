'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { AdminApiError, addSection, getStructureBook } from '../../lib/adminApi';
import { studyReadHref } from '../../lib/routes';
import { PUBLICATION_LABELS } from '../../lib/structureRules';

function AddSectionForm({ bookId, onDone }: { bookId: string; onDone: () => void }) {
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
      setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="admin-add">
      <summary>Add a section</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-field">
          <label htmlFor="owner-section-en">English title</label>
          <input
            id="owner-section-en"
            type="text"
            required
            value={titleEn}
            disabled={busy}
            onChange={(event) => setTitleEn(event.target.value)}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="owner-section-bn">Bangla title (optional)</label>
          <input
            id="owner-section-bn"
            type="text"
            value={titleBn}
            disabled={busy}
            onChange={(event) => setTitleBn(event.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="admin-error">
            {error}
          </p>
        ) : null}
        <button type="submit" className="admin-button" disabled={busy}>
          Add as a private draft
        </button>
      </form>
    </details>
  );
}

/**
 * The Owner's view of every section of a book, drafts included, so any book can be filled in from the
 * study pages (not only the ones that already have published material). Students never see this.
 */
export function OwnerSectionList({ bookId, view }: { bookId: string; view?: string }) {
  const { state, reload } = useAdminLoad(`owner-book:${bookId}`, () => getStructureBook(bookId));
  if (state.status === 'loading' || state.status === 'idle') {
    return <p role="status">Loading…</p>;
  }
  if (state.status === 'error') {
    return (
      <p role="alert" className="admin-error">
        {state.error.message}
      </p>
    );
  }
  const book = state.data;
  const readingSections = book.sections.filter((section) => !section.isQuestionBank);
  const hidden =
    book.publicationStatus !== 'PUBLISHED' || book.course.publicationStatus !== 'PUBLISHED';
  return (
    <section className="owner-sections" aria-label="Owner tools">
      <h2 className="study-h3">Owner: sections of this book</h2>
      {hidden ? (
        <p className="admin-note">
          Students cannot see this book yet (book: {PUBLICATION_LABELS[book.publicationStatus]},
          course: {PUBLICATION_LABELS[book.course.publicationStatus]}). You can still write the
          material here, then publish in{' '}
          <Link href={`/admin/structure/book?id=${encodeURIComponent(book.id)}`}>
            Books and sections
          </Link>
          .
        </p>
      ) : null}
      {readingSections.length === 0 ? (
        <p className="admin-note">No sections yet. Add the first one below.</p>
      ) : (
        <ol className="owner-section-list">
          {readingSections.map((section) => (
            <li key={section.id}>
              <Link href={studyReadHref(book.id, section.id, view)}>
                <strong>
                  {section.sequence}. {section.titleEn}
                </strong>
              </Link>{' '}
              <span className="admin-note">
                {section.unitCount} part(s) · {PUBLICATION_LABELS[section.publicationStatus]}
              </span>
            </li>
          ))}
        </ol>
      )}
      <AddSectionForm bookId={book.id} onDone={reload} />
    </section>
  );
}

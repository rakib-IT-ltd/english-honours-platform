'use client';

import { BackLink } from '../ui/BackLink';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { AdminApiError, addBook, getStructure } from '../../lib/adminApi';
import { PUBLICATION_LABELS } from '../../lib/structureRules';
import { AdminGate } from './AdminGate';
import { useAuth } from '../providers/AppProviders';

function AddBook({ courseId }: { courseId: string }) {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const created = await addBook(courseId, { titleEn: title });
      router.push(`/admin/structure/book?id=${encodeURIComponent(created.id)}`);
    } catch (problem) {
      setError(problem instanceof AdminApiError ? problem.message : 'Something went wrong');
      setBusy(false);
    }
  }
  return (
    <details className="admin-add">
      <summary>Add a book to this course</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-field">
          <label htmlFor={`new-book-${courseId}`}>English title</label>
          <input
            id={`new-book-${courseId}`}
            type="text"
            required
            value={title}
            disabled={busy}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        {error ? (
          <p role="alert" className="admin-error">
            {error}
          </p>
        ) : null}
        <button type="submit" className="admin-button" disabled={busy}>
          Add as a draft
        </button>
        <p className="admin-note">
          Only add books that belong to the course. You fill in the other details on the next
          screen.
        </p>
      </form>
    </details>
  );
}

function Tree() {
  const { state, reload } = useAdminLoad('structure', getStructure);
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
  return (
    <>
      <p className="admin-intro">
        Courses come from the verified official syllabus and cannot be edited here. You can add and
        edit the books of a course and the sections of each book.
      </p>
      <p className="back-button-row">
        <BackLink href="/admin">Back</BackLink>
      </p>
      {state.data.courses.map((course) => (
        <section key={course.id} aria-labelledby={`c-${course.id}`}>
          <h2 id={`c-${course.id}`}>
            {course.code} — {course.titleEn}
          </h2>
          <ul>
            {course.books.map((book) => (
              <li key={book.id}>
                <Link href={`/admin/structure/book?id=${encodeURIComponent(book.id)}`}>
                  {book.titleEn}
                </Link>{' '}
                <span className="admin-note">
                  · {book.sectionCount} section(s) · {PUBLICATION_LABELS[book.publicationStatus]}
                </span>
              </li>
            ))}
            {course.books.length === 0 ? <li className="admin-note">No books yet.</li> : null}
          </ul>
          <AddBook courseId={course.id} />
        </section>
      ))}
    </>
  );
}

export function StructureHome() {
  const { me } = useAuth();
  return (
    <AdminGate title="Books and sections">
      {me?.role === 'OWNER' ? <Tree /> : <p>Only the Owner edits the structure.</p>}
    </AdminGate>
  );
}

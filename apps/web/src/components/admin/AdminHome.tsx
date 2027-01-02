'use client';

import Link from 'next/link';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { getWorkspace } from '../../lib/adminApi';
import { AdminGate } from './AdminGate';
import { useAuth } from '../providers/AppProviders';

/** The Owner works in the Content Studio; writer profiles are the only other admin tool. */
function OwnerPanel() {
  return (
    <p>
      <Link href="/admin/studio">Content Studio</Link> ·{' '}
      <Link href="/admin/writers">Writer profiles</Link>
    </p>
  );
}

function Courses() {
  const { state, reload } = useAdminLoad('workspace', getWorkspace);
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
  const { courses } = state.data;
  if (courses.length === 0) {
    return <p>Nothing is assigned to you yet. The Owner assigns the courses and books you edit.</p>;
  }
  return (
    <div className="admin-courses">
      {courses.map((course) => (
        <section key={course.id} aria-labelledby={`course-${course.id}`}>
          <h2 id={`course-${course.id}`}>
            {course.code} — {course.titleEn}
          </h2>
          {course.books.map((book) => (
            <div key={book.id} className="admin-book">
              <h3>{book.titleEn}</h3>
              <ul>
                {book.sections.map((section) => (
                  <li key={section.id}>
                    <Link href={`/admin/section?id=${encodeURIComponent(section.id)}`}>
                      {section.sequence}. {section.titleEn}
                    </Link>
                    {section.waiting > 0 ? (
                      <span className="admin-count" title="Versions in progress">
                        {section.waiting} in progress
                      </span>
                    ) : null}
                    {section.publicationStatus !== 'PUBLISHED' ? (
                      <span className="admin-note"> (not published)</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}

export function AdminHome() {
  const { me } = useAuth();
  return (
    <AdminGate title="Academic content">
      <p className="admin-intro">
        {me?.role === 'OWNER'
          ? 'Write and publish study material in the Content Studio.'
          : 'Choose a section to write or improve its study material. Nothing you save goes live until the Owner approves it.'}
      </p>
      {me?.role === 'OWNER' ? <OwnerPanel /> : <Courses />}
    </AdminGate>
  );
}

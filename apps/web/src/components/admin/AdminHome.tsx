'use client';

import Link from 'next/link';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { getDashboard, getWorkspace } from '../../lib/adminApi';
import { AdminGate } from './AdminGate';
import { useAuth } from '../providers/AppProviders';

function OwnerPanel() {
  const { state } = useAdminLoad('dashboard', getDashboard);
  if (state.status !== 'ok') {
    return state.status === 'error' ? <p role="alert">{state.error.message}</p> : null;
  }
  const { revisions, editors, recentActivity } = state.data;
  const waiting = revisions.SUBMITTED + revisions.IN_REVIEW;
  return (
    <section aria-labelledby="owner-panel">
      <h2 id="owner-panel">For the Owner</h2>
      <div className="admin-dash">
        <div>
          <strong>{waiting}</strong>
          waiting for a decision
        </div>
        <div>
          <strong>{revisions.APPROVED}</strong>
          approved, not yet live
        </div>
        <div>
          <strong>{revisions.REJECTED}</strong>
          sent back
        </div>
        <div>
          <strong>{revisions.PUBLISHED}</strong>
          live versions
        </div>
        <div>
          <strong>{editors}</strong>
          editors
        </div>
      </div>
      <p>
        <Link href="/admin/reviews">Open the review queue</Link> ·{' '}
        <Link href="/admin/staff">Manage the editorial team</Link> ·{' '}
        <Link href="/admin/structure">Books and sections</Link> ·{' '}
        <Link href="/admin/suggestions">Reader suggestions</Link> ·{' '}
        <Link href="/admin/writers">Writer profiles</Link> ·{' '}
        <Link href="/admin/studio">Content Studio</Link>
      </p>
      {recentActivity.length > 0 ? (
        <details>
          <summary>Recent activity</summary>
          <ul>
            {recentActivity.map((event) => (
              <li key={event.id}>
                {new Date(event.createdAt).toLocaleString()} —{' '}
                {event.action.toLowerCase().replace(/_/g, ' ')}
                {event.actorName ? ` by ${event.actorName}` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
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
          ? 'Choose a section to edit its study material.'
          : 'Choose a section to write or improve its study material. Nothing you save goes live until the Owner approves it.'}
      </p>
      {me?.role === 'OWNER' ? <OwnerPanel /> : null}
      <Courses />
    </AdminGate>
  );
}

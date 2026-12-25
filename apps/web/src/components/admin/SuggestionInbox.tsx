'use client';

import { BackLink } from '../ui/BackLink';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  AdminApiError,
  decideSuggestion,
  getSuggestionFilters,
  getSuggestions,
} from '../../lib/adminApi';
import { KIND_NAMES } from '../../lib/suggestText';
import type { Suggestion, SuggestionFilter, SuggestionStatus } from '../../types/admin';
import { useAuth } from '../providers/AppProviders';
import { AdminGate } from './AdminGate';

export const SUGGESTION_STATUS_LABELS: Record<SuggestionStatus, string> = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  IMPLEMENTED: 'Implemented',
};
const STATUSES = Object.keys(SUGGESTION_STATUS_LABELS) as SuggestionStatus[];

/** One suggestion: read it, set its status by hand, keep a private note. Nothing here edits study material. */
function SuggestionCard({
  suggestion,
  onChanged,
}: {
  suggestion: Suggestion;
  onChanged: () => void;
}) {
  const [note, setNote] = useState(suggestion.reviewNote ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function decide(status: SuggestionStatus) {
    setBusy(true);
    setMessage(null);
    try {
      await decideSuggestion(suggestion.id, status, note.trim() || null);
      setMessage(`Marked ${SUGGESTION_STATUS_LABELS[status].toLowerCase()}.`);
      onChanged();
    } catch (caught) {
      setMessage(caught instanceof AdminApiError ? caught.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <div className="admin-unit-head">
        <strong>
          {suggestion.book.titleEn}
          {suggestion.section
            ? ` › ${suggestion.section.sequence}. ${suggestion.section.titleEn}`
            : ''}
        </strong>
        <span className="admin-badge">{SUGGESTION_STATUS_LABELS[suggestion.status]}</span>
      </div>
      <p className="admin-note">
        {suggestion.level.nameEn} · {suggestion.course.code} {suggestion.course.titleEn}
        {suggestion.kind ? ` · ${KIND_NAMES.en[suggestion.kind] ?? suggestion.kind}` : ''} · sent{' '}
        {new Date(suggestion.createdAt).toLocaleString()}
        {suggestion.contact ? ` · from ${suggestion.contact}` : ''}
      </p>
      <p className="suggestion-message">{suggestion.message}</p>
      <details>
        <summary>Decide</summary>
        <div className="admin-field">
          <label htmlFor={`note-${suggestion.id}`}>Private note (only you see it)</label>
          <textarea
            id={`note-${suggestion.id}`}
            rows={3}
            maxLength={3000}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <div className="admin-actions">
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className={`admin-button${status === suggestion.status ? ' admin-primary' : ''}`}
              disabled={busy}
              onClick={() => void decide(status)}
            >
              {SUGGESTION_STATUS_LABELS[status]}
            </button>
          ))}
        </div>
        <p className="admin-note">
          Accepting does not change any study material. To use a suggestion, open the material, edit
          it, and publish it yourself; then mark the suggestion Implemented.
        </p>
        {message ? <p role="status">{message}</p> : null}
      </details>
    </li>
  );
}

function Inbox() {
  const [filter, setFilter] = useState<SuggestionFilter>({ status: 'PENDING' });
  const options = useAdminLoad('suggestion-filters', getSuggestionFilters);
  const { state, reload } = useAdminLoad(`suggestions:${JSON.stringify(filter)}`, () =>
    getSuggestions(filter),
  );
  const choices = options.state.status === 'ok' ? options.state.data : null;

  const set = (patch: Partial<SuggestionFilter>) => setFilter({ ...filter, ...patch, page: 1 });
  const coursesOf =
    choices?.courses.filter((c) => !filter.levelId || c.levelId === filter.levelId) ?? [];
  const booksOf =
    choices?.books.filter((b) => !filter.courseId || b.courseId === filter.courseId) ?? [];
  const sectionsOf =
    choices?.sections.filter((s) => !filter.bookId || s.bookId === filter.bookId) ?? [];

  const select = (
    label: string,
    value: string | undefined,
    list: { id: string; label: string }[],
    onChange: (value: string | undefined) => void,
  ) => (
    <div className="admin-field">
      <label>
        {label}
        <select value={value ?? ''} onChange={(event) => onChange(event.target.value || undefined)}>
          <option value="">All</option>
          {list.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <>
      <p className="back-button-row">
        <BackLink href="/admin">Back</BackLink>
      </p>
      <div role="tablist" aria-label="Status" className="admin-tabs">
        {[undefined, ...STATUSES].map((status) => {
          const count =
            state.status === 'ok'
              ? status
                ? state.data.statusCounts[status]
                : Object.values(state.data.statusCounts).reduce((a, b) => a + b, 0)
              : null;
          return (
            <button
              key={status ?? 'ALL'}
              type="button"
              role="tab"
              aria-selected={filter.status === status}
              className={filter.status === status ? 'is-active' : undefined}
              onClick={() => set({ status })}
            >
              {status ? SUGGESTION_STATUS_LABELS[status] : 'All'}
              {count === null ? '' : ` (${count})`}
            </button>
          );
        })}
      </div>
      <div className="admin-row">
        {select(
          'Academic year',
          filter.levelId,
          (choices?.levels ?? []).map((l) => ({ id: l.id, label: l.nameEn })),
          (levelId) =>
            set({ levelId, courseId: undefined, bookId: undefined, sectionId: undefined }),
        )}
        {select(
          'Subject',
          filter.courseId,
          coursesOf.map((c) => ({ id: c.id, label: `${c.code} · ${c.titleEn}` })),
          (courseId) => set({ courseId, bookId: undefined, sectionId: undefined }),
        )}
        {select(
          'Book',
          filter.bookId,
          booksOf.map((b) => ({ id: b.id, label: b.titleEn })),
          (bookId) => set({ bookId, sectionId: undefined }),
        )}
        {select(
          'Section',
          filter.sectionId,
          sectionsOf.map((s) => ({ id: s.id, label: `${s.sequence}. ${s.titleEn}` })),
          (sectionId) => set({ sectionId }),
        )}
      </div>
      {state.status === 'loading' || state.status === 'idle' ? <p role="status">Loading…</p> : null}
      {state.status === 'error' ? (
        <p role="alert">
          {state.error.message}{' '}
          <button type="button" className="admin-link-button" onClick={reload}>
            Try again
          </button>
        </p>
      ) : null}
      {state.status === 'ok' && state.data.items.length === 0 ? <p>No suggestions here.</p> : null}
      {state.status === 'ok' && state.data.items.length > 0 ? (
        <>
          <ul className="suggestion-list">
            {state.data.items.map((suggestion) => (
              <SuggestionCard key={suggestion.id} suggestion={suggestion} onChanged={reload} />
            ))}
          </ul>
          <div className="admin-actions">
            <button
              type="button"
              className="admin-button"
              disabled={state.data.page <= 1}
              onClick={() => setFilter({ ...filter, page: state.data.page - 1 })}
            >
              Newer
            </button>
            <button
              type="button"
              className="admin-button"
              disabled={state.data.page * state.data.pageSize >= state.data.total}
              onClick={() => setFilter({ ...filter, page: state.data.page + 1 })}
            >
              Older
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

export function SuggestionInbox() {
  const { me } = useAuth();
  return (
    <AdminGate title="Suggestions">
      {me?.role === 'OWNER' ? <Inbox /> : <p>Only the Owner can read the suggestions.</p>}
    </AdminGate>
  );
}

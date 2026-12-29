'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { AdminApiError, decideWriterSuggestion, getWriterSuggestions } from '../../lib/adminApi';
import { writerHref, writerWorkHref } from '../../lib/routes';
import { SECTION_LABELS, WORK_SECTION_LABELS } from '../../lib/writerRules';
import type { SuggestionStatus, WriterSuggestion } from '../../types/admin';
import { BackLink } from '../ui/BackLink';
import { SUGGESTION_STATUS_LABELS } from './SuggestionInbox';
import { OwnerOnly } from './OwnerOnly';

const STATUSES = Object.keys(SUGGESTION_STATUS_LABELS) as SuggestionStatus[];

function Card({ suggestion, onChanged }: { suggestion: WriterSuggestion; onChanged: () => void }) {
  const [note, setNote] = useState(suggestion.reviewNote ?? '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const { writer, work } = suggestion;
  const part = suggestion.sectionKey
    ? ((work ? WORK_SECTION_LABELS : SECTION_LABELS)[suggestion.sectionKey] ??
      WORK_SECTION_LABELS[suggestion.sectionKey] ??
      SECTION_LABELS[suggestion.sectionKey] ??
      suggestion.sectionKey)
    : null;

  async function decide(status: SuggestionStatus) {
    setBusy(true);
    setMessage(null);
    try {
      await decideWriterSuggestion(suggestion.id, status, note.trim() || null);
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
          <Link href={writerHref(writer.slug)}>{writer.name}</Link>
          {work ? (
            <>
              {' › '}
              <Link href={writerWorkHref(writer.slug, work.slug)}>{work.title}</Link>
            </>
          ) : null}
          {part ? ` › ${part}` : ''}
        </strong>
        <span className="admin-badge">{SUGGESTION_STATUS_LABELS[suggestion.status]}</span>
      </div>
      <p className="admin-note">
        sent {new Date(suggestion.createdAt).toLocaleString()}
        {suggestion.contact ? ` · from ${suggestion.contact}` : ''}
      </p>
      <p className="suggestion-message">{suggestion.message}</p>
      <details>
        <summary>Decide</summary>
        <div className="admin-field">
          <label htmlFor={`wnote-${suggestion.id}`}>Private note (only you see it)</label>
          <textarea
            id={`wnote-${suggestion.id}`}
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
          Accepting does not change the profile. Edit and publish it yourself, then mark the
          suggestion Implemented.
        </p>
        {message ? <p role="status">{message}</p> : null}
      </details>
    </li>
  );
}

function Inbox() {
  const [status, setStatus] = useState<SuggestionStatus | undefined>('PENDING');
  const [page, setPage] = useState(1);
  const { state, reload } = useAdminLoad(`writer-suggestions:${status ?? 'ALL'}:${page}`, () =>
    getWriterSuggestions(status, page),
  );
  const pick = (next: SuggestionStatus | undefined) => {
    setStatus(next);
    setPage(1);
  };
  return (
    <>
      <p className="back-button-row">
        <BackLink href="/admin/writers">Back</BackLink>
      </p>
      <div role="tablist" aria-label="Status" className="admin-tabs">
        {[undefined, ...STATUSES].map((value) => {
          const count =
            state.status === 'ok'
              ? value
                ? state.data.statusCounts[value]
                : Object.values(state.data.statusCounts).reduce((a, b) => a + b, 0)
              : null;
          return (
            <button
              key={value ?? 'ALL'}
              type="button"
              role="tab"
              aria-selected={status === value}
              className={status === value ? 'is-active' : undefined}
              onClick={() => pick(value)}
            >
              {value ? SUGGESTION_STATUS_LABELS[value] : 'All'}
              {count === null ? '' : ` (${count})`}
            </button>
          );
        })}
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
            {state.data.items.map((item) => (
              <Card key={item.id} suggestion={item} onChanged={reload} />
            ))}
          </ul>
          <div className="admin-actions">
            <button
              type="button"
              className="admin-button"
              disabled={state.data.page <= 1}
              onClick={() => setPage(state.data.page - 1)}
            >
              Newer
            </button>
            <button
              type="button"
              className="admin-button"
              disabled={state.data.page * state.data.pageSize >= state.data.total}
              onClick={() => setPage(state.data.page + 1)}
            >
              Older
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}

export function WriterSuggestionInbox() {
  return (
    <OwnerOnly title="Writer suggestions">
      <Inbox />
    </OwnerOnly>
  );
}

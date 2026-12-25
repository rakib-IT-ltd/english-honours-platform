'use client';

import { BackLink } from '../ui/BackLink';
import Link from 'next/link';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { getQueue } from '../../lib/adminApi';
import { KIND_LABELS, LANGUAGE_NAMES } from '../../lib/adminRules';
import type { RevisionStatus } from '../../types/admin';
import { AdminGate } from './AdminGate';
import { StatusBadge } from './StatusBadge';
import { useAuth } from '../providers/AppProviders';

const FILTERS: { label: string; statuses: RevisionStatus[] }[] = [
  { label: 'Waiting for a decision', statuses: ['SUBMITTED', 'IN_REVIEW'] },
  { label: 'Approved, not yet live', statuses: ['APPROVED'] },
  { label: 'Sent back', statuses: ['REJECTED'] },
  { label: 'Drafts', statuses: ['DRAFT'] },
];

function Queue() {
  const [filter, setFilter] = useState(0);
  const chosen = FILTERS[filter]!;
  const { state, reload } = useAdminLoad(`queue:${chosen.statuses.join(',')}`, () =>
    getQueue(chosen.statuses),
  );
  return (
    <>
      <p className="back-button-row">
        <BackLink href="/admin">Back</BackLink>
      </p>
      <div role="tablist" aria-label="Show" className="admin-tabs">
        {FILTERS.map((option, index) => (
          <button
            key={option.label}
            type="button"
            role="tab"
            aria-selected={index === filter}
            className={index === filter ? 'is-active' : undefined}
            onClick={() => setFilter(index)}
          >
            {option.label}
          </button>
        ))}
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
      {state.status === 'ok' && state.data.length === 0 ? <p>Nothing here.</p> : null}
      {state.status === 'ok' && state.data.length > 0 ? (
        <ul className="admin-units">
          {state.data.map((entry) => (
            <li key={entry.id}>
              <div className="admin-unit-head">
                <Link href={`/admin/review?id=${encodeURIComponent(entry.id)}`}>
                  <strong>{KIND_LABELS[entry.kind]}</strong> · {LANGUAGE_NAMES[entry.language]} ·
                  version {entry.versionNumber}
                </Link>
                <StatusBadge status={entry.status} />
              </div>
              <p className="admin-note">
                {entry.bookTitle} › {entry.sectionTitle}
                {entry.authorName ? ` · by ${entry.authorName}` : ''}
                {entry.submittedAt
                  ? ` · submitted ${new Date(entry.submittedAt).toLocaleString()}`
                  : ''}
              </p>
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function ReviewQueue() {
  const { me } = useAuth();
  return (
    <AdminGate title="Review">
      {me?.role === 'OWNER' ? <Queue /> : <p>Only the Owner can review and publish.</p>}
    </AdminGate>
  );
}

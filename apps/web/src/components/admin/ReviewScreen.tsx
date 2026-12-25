'use client';

import { BackLink } from '../ui/BackLink';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  AdminApiError,
  compareRevision,
  decide,
  getRevision,
  type OwnerAction,
} from '../../lib/adminApi';
import {
  KIND_LABELS,
  LANGUAGE_NAMES,
  fieldLabels,
  fieldRule,
  ownerActions,
} from '../../lib/adminRules';
import { diffText } from '../../lib/textDiff';
import type { Lang, Revision } from '../../types/admin';
import type { StudyKind } from '../../types/study';
import { AdminGate } from './AdminGate';
import { StatusBadge } from './StatusBadge';
import { useAuth } from '../providers/AppProviders';

function Changes({
  kind,
  language,
  from,
  to,
}: {
  kind: StudyKind;
  language: Lang;
  from: Revision;
  to: Revision | null;
}) {
  const rule = fieldRule(kind, language);
  const labels = fieldLabels(kind, language);
  const fields = (['text', 'note'] as const).filter((field) => rule && rule[field] !== 'forbidden');
  return (
    <div className="admin-diff">
      {fields.map((field) => {
        const after = from[field] ?? '';
        const before = to?.[field] ?? '';
        const parts = diffText(before, after);
        const changed = before !== after;
        return (
          <section key={field}>
            <h3>{labels[field] || (field === 'text' ? 'Text' : 'Note')}</h3>
            {!changed ? <p className="admin-note">No change in this box.</p> : null}
            <p className="admin-diff-text" lang={language}>
              {parts.length === 0 ? <em>(empty)</em> : null}
              {parts.map((part, index) =>
                part.kind === 'same' ? (
                  <span key={index}>{part.text}</span>
                ) : part.kind === 'added' ? (
                  <ins key={index}>{part.text}</ins>
                ) : (
                  <del key={index}>{part.text}</del>
                ),
              )}
            </p>
          </section>
        );
      })}
    </div>
  );
}

function Review({ id }: { id: string }) {
  const { state, reload } = useAdminLoad(`revision:${id}`, () => getRevision(id));
  const [against, setAgainst] = useState<'published' | 'previous'>('published');
  const compared = useAdminLoad(
    state.status === 'ok' ? `compare:${id}:${against}:${state.data.updatedAt}` : null,
    () => compareRevision(id, against),
  );
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert">
        {state.error.message} <Link href="/admin/reviews">Back to the queue</Link>
      </p>
    );
  }
  const revision = state.data;
  const allowed = ownerActions(revision.status, revision.publishedAt !== null);

  async function run(action: OwnerAction, done: string) {
    if (action === 'reject' && comment.trim() === '') {
      setError('Please write the reason for sending it back, so the editor knows what to fix.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      await decide(id, action, comment.trim() || null);
      setMessage(done);
      setComment('');
      reload();
    } catch (failure) {
      setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const confirmed = (question: string) => window.confirm(question);
  const anyAction = Object.values(allowed).some(Boolean);

  return (
    <>
      <p className="back-button-row">
        <BackLink href="/admin/reviews">Review queue</BackLink>
      </p>
      <p>
        <Link
          href={`/admin/edit?${new URLSearchParams({ section: revision.sectionId, item: revision.itemId, lang: revision.language }).toString()}`}
        >
          Open in the editor
        </Link>
      </p>
      <h2>
        {KIND_LABELS[revision.kind]} · {LANGUAGE_NAMES[revision.language]} · version{' '}
        {revision.versionNumber} <StatusBadge status={revision.status} />
      </h2>

      <div className="admin-row">
        <div className="admin-field">
          <label htmlFor="against">Compare with</label>
          <select
            id="against"
            value={against}
            onChange={(event) => setAgainst(event.target.value as 'published' | 'previous')}
          >
            <option value="published">The version students see now</option>
            <option value="previous">The version before this one</option>
          </select>
        </div>
      </div>
      <p className="admin-note">
        <ins>Added</ins> and <del>removed</del> words are marked, compared with{' '}
        {compared.state.status === 'ok' && compared.state.data.to
          ? `version ${compared.state.data.to.versionNumber}`
          : 'nothing (there is no such version)'}
        .
      </p>
      {compared.state.status === 'error' ? (
        <p role="alert">{compared.state.error.message}</p>
      ) : (
        <Changes
          kind={revision.kind}
          language={revision.language}
          from={compared.state.status === 'ok' ? compared.state.data.from : revision}
          to={compared.state.status === 'ok' ? compared.state.data.to : null}
        />
      )}

      {revision.reviewComment ? (
        <div className="admin-feedback" role="note">
          <strong>Last comment{revision.reviewerName ? ` (${revision.reviewerName})` : ''}:</strong>{' '}
          {revision.reviewComment}
        </div>
      ) : null}

      {anyAction ? (
        <div className="admin-decision">
          <div className="admin-field">
            <label htmlFor="decision-comment">
              Comment (required when sending back; the editor sees it)
            </label>
            <textarea
              id="decision-comment"
              rows={3}
              value={comment}
              disabled={busy}
              onChange={(event) => setComment(event.target.value)}
            />
          </div>
          <div className="admin-actions">
            {allowed.approveAndPublish ? (
              <button
                type="button"
                className="admin-button admin-primary"
                disabled={busy}
                onClick={() =>
                  confirmed('Approve and publish? Students will see this version immediately.') &&
                  void run('approve-and-publish', 'Approved and published.')
                }
              >
                Approve and publish
              </button>
            ) : null}
            {allowed.approve ? (
              <button
                type="button"
                className="admin-button"
                disabled={busy}
                onClick={() =>
                  void run('approve', 'Approved. It is not live until you publish it.')
                }
              >
                Approve only
              </button>
            ) : null}
            {allowed.open ? (
              <button
                type="button"
                className="admin-button"
                disabled={busy}
                onClick={() => void run('open', 'Marked as being reviewed.')}
              >
                Start reviewing
              </button>
            ) : null}
            {allowed.reject ? (
              <button
                type="button"
                className="admin-button admin-danger"
                disabled={busy}
                onClick={() => void run('reject', 'Sent back to the editor.')}
              >
                Send back
              </button>
            ) : null}
            {allowed.publish ? (
              <button
                type="button"
                className="admin-button admin-primary"
                disabled={busy}
                onClick={() =>
                  confirmed('Publish? Students will see this version immediately.') &&
                  void run('publish', 'Published.')
                }
              >
                Publish
              </button>
            ) : null}
            {allowed.withdraw ? (
              <button
                type="button"
                className="admin-button admin-danger"
                disabled={busy}
                onClick={() =>
                  confirmed(
                    'Take this version offline? Students will no longer see this language of this part.',
                  ) && void run('withdraw', 'Taken offline.')
                }
              >
                Take offline
              </button>
            ) : null}
            {allowed.restore ? (
              <button
                type="button"
                className="admin-button admin-primary"
                disabled={busy}
                onClick={() =>
                  confirmed(
                    'Bring this version back? It becomes a new version and goes live immediately.',
                  ) && void run('restore', 'Restored as a new published version.')
                }
              >
                Restore this version
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="admin-note">No decision is needed for a version in this state.</p>
      )}
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}

      <details className="admin-history-box" open>
        <summary>History of this version</summary>
        <ul>
          {revision.events.map((event) => (
            <li key={event.id}>
              {new Date(event.createdAt).toLocaleString()} —{' '}
              {event.action.toLowerCase().replace(/_/g, ' ')}
              {event.actorName ? ` by ${event.actorName}` : ''}
              {event.comment ? `: “${event.comment}”` : ''}
            </li>
          ))}
        </ul>
      </details>
    </>
  );
}

export function ReviewScreen() {
  const { me } = useAuth();
  const id = useSearchParams().get('id');
  return (
    <AdminGate title="Review">
      {me?.role !== 'OWNER' ? (
        <p>Only the Owner can review and publish.</p>
      ) : id ? (
        <Review id={id} />
      ) : (
        <p>
          No version chosen. <Link href="/admin/reviews">Go to the queue</Link>.
        </p>
      )}
    </AdminGate>
  );
}

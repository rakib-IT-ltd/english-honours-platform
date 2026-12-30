'use client';

import { BackLink } from '../ui/BackLink';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  AdminApiError,
  act,
  getHistory,
  getSection,
  saveDraft,
  type EditorAction,
} from '../../lib/adminApi';
import {
  KIND_LABELS,
  LANGUAGE_NAMES,
  editorActions,
  fieldLabels,
  fieldRule,
  languagesOf,
  submissionProblems,
} from '../../lib/adminRules';
import type { AdminUnit, HistoryEntry, Lang, Revision } from '../../types/admin';
import { AdminGate } from './AdminGate';
import { useAuth } from '../providers/AppProviders';
import { plainToHtml } from '../../lib/richText';
import { ContentFields, toBody, type FieldValues } from './ContentFields';
import { StatusBadge } from './StatusBadge';

export const toValues = (revision: Revision | null): FieldValues => ({
  text: revision?.text ?? '',
  note: revision?.note ?? '',
  example: revision?.example ?? '',
  html: revision?.html ?? plainToHtml(revision?.text),
});

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '');

function History({ itemId, language, round }: { itemId: string; language: Lang; round: number }) {
  const { me } = useAuth();
  const { state } = useAdminLoad(`history:${itemId}:${language}:${round}`, () =>
    getHistory(itemId, language),
  );
  if (state.status !== 'ok') {
    return (
      <p className="admin-note">{state.status === 'error' ? state.error.message : 'Loading…'}</p>
    );
  }
  const entries: HistoryEntry[] = state.data;
  const isOwner = me?.role === 'OWNER';
  if (entries.length === 0) return <p className="admin-note">No versions yet.</p>;
  return (
    <ol className="admin-history">
      {entries.map((entry) => (
        <li key={entry.id}>
          <strong>Version {entry.versionNumber}</strong> <StatusBadge status={entry.status} />
          {isOwner ? (
            <>
              {' '}
              <Link href={`/admin/review?id=${encodeURIComponent(entry.id)}`}>
                {entry.publishedAt &&
                (entry.status === 'SUPERSEDED' || entry.status === 'WITHDRAWN')
                  ? 'Open or restore'
                  : 'Open'}
              </Link>
            </>
          ) : null}
          <ul>
            {entry.events.map((event) => (
              <li key={event.id}>
                {when(event.createdAt)} — {event.action.toLowerCase().replace(/_/g, ' ')}
                {event.actorName ? ` by ${event.actorName}` : ''}
                {event.comment ? `: “${event.comment}”` : ''}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Editor({
  sectionId,
  unit,
  language,
  onChanged,
  round,
}: {
  sectionId: string;
  unit: AdminUnit;
  language: Lang;
  onChanged: () => void;
  round: number;
}) {
  const { published, working } = unit.languages[language];
  const status = working?.status ?? null;
  const allowed = editorActions(status);
  const [values, setValues] = useState<FieldValues>(toValues(working));
  const [loadedFrom, setLoadedFrom] = useState(working?.updatedAt ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // A fresh copy from the server (after a save or another action) replaces what is in the boxes.
  const serverStamp = working ? `${working.id}:${working.updatedAt}:${working.status}` : 'none';
  const [seen, setSeen] = useState(serverStamp);
  if (seen !== serverStamp) {
    setSeen(serverStamp);
    setValues(toValues(working));
    setLoadedFrom(working?.updatedAt ?? null);
  }

  const baseline = toValues(working);
  const dirty =
    values.text !== baseline.text ||
    values.note !== baseline.note ||
    values.example !== baseline.example ||
    values.html !== baseline.html;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  async function run(work: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      setMessage(await work());
      onChanged();
    } catch (failure) {
      setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    saveDraft(unit.id, language, {
      ...toBody(unit.kind, language, values),
      expectedUpdatedAt: loadedFrom,
    });

  const problems = submissionProblems(unit.kind, language, values);
  const labels = fieldLabels(unit.kind, language);

  return (
    <div className="admin-editor">
      <div className="admin-status-line">
        {working ? (
          <>
            <StatusBadge status={working.status} /> <span>Version {working.versionNumber}</span>
          </>
        ) : (
          <span>No draft yet. Start writing to create one.</span>
        )}
        {published ? (
          <span className="admin-note">
            {' '}
            · Version {published.versionNumber} is live for students
          </span>
        ) : (
          <span className="admin-note"> · Not live yet</span>
        )}
      </div>

      {working?.status === 'REJECTED' && working.reviewComment ? (
        <div className="admin-feedback" role="note">
          <strong>Sent back{working.reviewerName ? ` by ${working.reviewerName}` : ''}:</strong>{' '}
          {working.reviewComment}
        </div>
      ) : null}
      {status === 'SUBMITTED' ? (
        <p className="admin-note">Submitted. You can take it back to edit while it waits.</p>
      ) : null}
      {status === 'IN_REVIEW' ? (
        <p className="admin-note">The Owner is reviewing this version.</p>
      ) : null}
      {status === 'APPROVED' ? (
        <p className="admin-note">Approved. It will go live when the Owner publishes it.</p>
      ) : null}

      <ContentFields
        key={serverStamp}
        kind={unit.kind}
        language={language}
        values={values}
        onChange={setValues}
        disabled={busy || !allowed.save}
        idPrefix={`edit-${language}`}
      />

      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}

      <div className="admin-actions">
        {allowed.save ? (
          <button
            type="button"
            className="admin-button"
            disabled={busy || !dirty}
            onClick={() => void run(async () => (await save(), 'Draft saved.'))}
          >
            Save draft
          </button>
        ) : null}
        {allowed.save ? (
          <button
            type="button"
            className="admin-button admin-primary"
            disabled={busy || problems.length > 0}
            title={problems.join('. ') || undefined}
            onClick={() =>
              void run(async () => {
                const draft = dirty || status === null ? await save() : working;
                if (!draft) throw new AdminApiError(0, 'Nothing to submit');
                await act(draft.id, 'submit');
                return 'Submitted for review.';
              })
            }
          >
            Submit for review
          </button>
        ) : null}
        {allowed.reopen && working ? (
          <button
            type="button"
            className="admin-button"
            disabled={busy}
            onClick={() =>
              void run(async () => (await act(working.id, 'reopen'), 'Back to draft.'))
            }
          >
            {status === 'REJECTED' ? 'Edit again' : 'Take back to draft'}
          </button>
        ) : null}
        {allowed.discard && working ? (
          <button
            type="button"
            className="admin-button admin-danger"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  'Discard this draft? The text you wrote is kept in the history only.',
                )
              ) {
                void run(
                  async () => (
                    await act(working.id, 'discard' satisfies EditorAction),
                    'Draft discarded.'
                  ),
                );
              }
            }}
          >
            Discard draft
          </button>
        ) : null}
      </div>
      {problems.length > 0 && allowed.save ? (
        <p className="admin-note">To submit: {problems.join('. ')}.</p>
      ) : null}
      {published ? (
        <details className="admin-live">
          <summary>Live version {published.versionNumber} (what students see now)</summary>
          {published.text ? (
            <p lang={language}>
              <strong>{labels.text || 'Text'}:</strong> {published.text}
            </p>
          ) : null}
          {published.note ? (
            <p lang={language}>
              <strong>{labels.note || 'Note'}:</strong> {published.note}
            </p>
          ) : null}
          {published.example ? (
            <p lang={language}>
              <strong>{labels.example || 'Example'}:</strong> {published.example}
            </p>
          ) : null}
        </details>
      ) : null}
      <details className="admin-history-box">
        <summary>History</summary>
        <History itemId={unit.id} language={language} round={round} />
      </details>
      <p className="back-button-row">
        <BackLink href={`/admin/section?id=${encodeURIComponent(sectionId)}`}>
          Back to the section
        </BackLink>
      </p>
    </div>
  );
}

function Screen({
  sectionId,
  itemId,
  initial,
}: {
  sectionId: string;
  itemId: string;
  initial: Lang;
}) {
  const router = useRouter();
  const [language, setLanguage] = useState<Lang>(initial);
  const { state, reload } = useAdminLoad(`edit:${sectionId}`, () => getSection(sectionId));
  const [round, setRound] = useState(0);

  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert">
        {state.error.message} <Link href="/admin">Back to the list</Link>
      </p>
    );
  }
  const unit = state.data.units.find((candidate) => candidate.id === itemId);
  if (!unit) {
    return (
      <p role="alert">
        This part was not found (it may be archived or not assigned to you).{' '}
        <Link href={`/admin/section?id=${encodeURIComponent(sectionId)}`}>Back to the section</Link>
      </p>
    );
  }
  const languages = languagesOf(unit.kind);
  const active = fieldRule(unit.kind, language) ? language : (languages[0] ?? 'en');
  return (
    <>
      <p className="admin-note">
        {state.data.sequence}. {state.data.titleEn}
      </p>
      <h2>{KIND_LABELS[unit.kind]}</h2>
      {languages.length > 1 ? (
        <div role="tablist" aria-label="Language" className="admin-tabs">
          {languages.map((option) => (
            <button
              key={option}
              type="button"
              role="tab"
              aria-selected={option === active}
              className={option === active ? 'is-active' : undefined}
              onClick={() => {
                setLanguage(option);
                router.replace(
                  `/admin/edit?${new URLSearchParams({ section: sectionId, item: itemId, lang: option }).toString()}`,
                );
              }}
            >
              {LANGUAGE_NAMES[option]}
            </button>
          ))}
        </div>
      ) : (
        <p className="admin-note">{LANGUAGE_NAMES[active]} only</p>
      )}
      <Editor
        key={active}
        sectionId={sectionId}
        unit={unit}
        language={active}
        round={round}
        onChanged={() => {
          setRound((value) => value + 1);
          reload();
        }}
      />
    </>
  );
}

export function UnitEditor() {
  const params = useSearchParams();
  const sectionId = params.get('section');
  const itemId = params.get('item');
  const lang: Lang = params.get('lang') === 'bn' ? 'bn' : 'en';
  return (
    <AdminGate title="Academic content">
      {sectionId && itemId ? (
        <Screen sectionId={sectionId} itemId={itemId} initial={lang} />
      ) : (
        <p>
          No part chosen. <Link href="/admin">Go back</Link>.
        </p>
      )}
    </AdminGate>
  );
}

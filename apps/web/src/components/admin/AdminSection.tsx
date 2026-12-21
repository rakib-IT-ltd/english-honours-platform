'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { AdminApiError, createUnit, getSection, setArchived } from '../../lib/adminApi';
import { useAuth } from '../providers/AppProviders';
import {
  KINDS_IN_ORDER,
  KIND_LABELS,
  LANGUAGE_NAMES,
  languagesOf,
  submissionProblems,
} from '../../lib/adminRules';
import type { AdminUnit, Lang } from '../../types/admin';
import type { StudyKind } from '../../types/study';
import { AdminGate } from './AdminGate';
import { ContentFields, toBody, type FieldValues } from './ContentFields';
import { StatusBadge } from './StatusBadge';

function preview(unit: AdminUnit): string {
  const revision =
    unit.languages.en.working ??
    unit.languages.en.published ??
    unit.languages.bn.working ??
    unit.languages.bn.published;
  const text = (revision?.text ?? revision?.note ?? '').replace(/\s+/g, ' ').trim();
  return text.length > 90 ? `${text.slice(0, 90)}…` : text || '(empty)';
}

function editHref(sectionId: string, itemId: string, language: Lang): string {
  const query = new URLSearchParams({ section: sectionId, item: itemId, lang: language });
  return `/admin/edit?${query.toString()}`;
}

function AddUnit({ sectionId }: { sectionId: string }) {
  const router = useRouter();
  const [kind, setKind] = useState<StudyKind>('SUMMARY');
  const [language, setLanguage] = useState<Lang>('en');
  const [values, setValues] = useState<FieldValues>({ text: '', note: '', html: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const languages = languagesOf(kind);
  const chosenLanguage: Lang = languages.includes(language) ? language : (languages[0] ?? 'en');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const problems = submissionProblems(kind, chosenLanguage, values);
    if (problems.length > 0) {
      setError(problems.join('. '));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const created = await createUnit(sectionId, {
        kind,
        language: chosenLanguage,
        ...toBody(kind, chosenLanguage, values),
      });
      router.push(editHref(sectionId, created.itemId, chosenLanguage));
    } catch (failure) {
      setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong');
      setBusy(false);
    }
  }

  return (
    <details className="admin-add">
      <summary>Add a new part to this section</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-row">
          <div className="admin-field">
            <label htmlFor="new-kind">Kind</label>
            <select
              id="new-kind"
              value={kind}
              onChange={(event) => {
                setKind(event.target.value as StudyKind);
                setValues({ text: '', note: '', html: '' });
              }}
            >
              {KINDS_IN_ORDER.map((option) => (
                <option key={option} value={option}>
                  {KIND_LABELS[option]}
                </option>
              ))}
            </select>
          </div>
          <div className="admin-field">
            <label htmlFor="new-language">Language</label>
            <select
              id="new-language"
              value={chosenLanguage}
              disabled={languages.length < 2}
              onChange={(event) => {
                setLanguage(event.target.value as Lang);
                setValues({ text: '', note: '', html: '' });
              }}
            >
              {languages.map((option) => (
                <option key={option} value={option}>
                  {LANGUAGE_NAMES[option]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <ContentFields
          key={`${kind}-${chosenLanguage}`}
          kind={kind}
          language={chosenLanguage}
          values={values}
          onChange={setValues}
          disabled={busy}
          idPrefix="new"
        />
        {error ? (
          <p role="alert" className="admin-error">
            {error}
          </p>
        ) : null}
        <button type="submit" className="admin-button" disabled={busy}>
          {busy ? 'Creating…' : 'Create as draft'}
        </button>
        <p className="admin-note">
          It stays hidden from students until you submit it and the Owner publishes it.
        </p>
      </form>
    </details>
  );
}

function ArchiveButton({ unit, onDone }: { unit: AdminUnit; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const archived = unit.archivedAt !== null;
  return (
    <>
      <button
        type="button"
        className="admin-link-button"
        disabled={busy}
        onClick={() => {
          const question = archived
            ? 'Bring this part back? Its live versions become visible to students again.'
            : 'Hide this part from students? Nothing is deleted and you can bring it back.';
          if (!window.confirm(question)) return;
          setBusy(true);
          setError(null);
          setArchived(unit.id, !archived, null)
            .then(onDone)
            .catch((failure: unknown) =>
              setError(failure instanceof AdminApiError ? failure.message : 'Something went wrong'),
            )
            .finally(() => setBusy(false));
        }}
      >
        {archived ? 'Bring back' : 'Hide from students'}
      </button>
      {error ? (
        <span role="alert" className="admin-error">
          {' '}
          {error}
        </span>
      ) : null}
    </>
  );
}

function Units({ sectionId }: { sectionId: string }) {
  const { me } = useAuth();
  const { state, reload } = useAdminLoad(`section:${sectionId}`, () => getSection(sectionId));
  if (state.status === 'loading' || state.status === 'idle') return <p role="status">Loading…</p>;
  if (state.status === 'error') {
    return (
      <p role="alert">
        {state.error.message}{' '}
        <button type="button" className="admin-link-button" onClick={reload}>
          Try again
        </button>{' '}
        <Link href="/admin">Back to the list</Link>
      </p>
    );
  }
  const section = state.data;
  return (
    <>
      <p>
        <Link href="/admin">← All sections</Link>
      </p>
      <h2>
        {section.sequence}. {section.titleEn}
      </h2>
      {section.units.length === 0 ? <p>This section has no study material yet.</p> : null}
      <ul className="admin-units">
        {section.units.map((unit) => (
          <li key={unit.id} className={unit.archivedAt ? 'is-archived' : undefined}>
            <div className="admin-unit-head">
              <strong>{KIND_LABELS[unit.kind]}</strong>
              <span className="admin-note">#{unit.sequence}</span>
              {unit.archivedAt ? <span className="admin-note"> (archived)</span> : null}
            </div>
            <p className="admin-preview">{preview(unit)}</p>
            <ul className="admin-langs">
              {languagesOf(unit.kind).map((language) => {
                const { published, working } = unit.languages[language];
                return (
                  <li key={language}>
                    <Link href={editHref(section.id, unit.id, language)}>
                      {LANGUAGE_NAMES[language]}
                    </Link>
                    {working ? (
                      <StatusBadge status={working.status} />
                    ) : published ? (
                      <StatusBadge status="PUBLISHED" />
                    ) : (
                      <span className="admin-note">not written yet</span>
                    )}
                    {working && published ? (
                      <span className="admin-note"> (a version is live)</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
            {me?.role === 'OWNER' ? <ArchiveButton unit={unit} onDone={reload} /> : null}
          </li>
        ))}
      </ul>
      <AddUnit sectionId={section.id} />
    </>
  );
}

export function AdminSection() {
  const sectionId = useSearchParams().get('id');
  return (
    <AdminGate title="Academic content">
      {sectionId ? (
        <Units sectionId={sectionId} />
      ) : (
        <p>
          No section chosen. <Link href="/admin">Go back</Link>.
        </p>
      )}
    </AdminGate>
  );
}

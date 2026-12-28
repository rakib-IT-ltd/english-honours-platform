'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useAction } from '../../hooks/useAction';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { changeWriter, deleteWriter, getWriter, setWriterStatus } from '../../lib/adminApi';
import {
  CATEGORY_LABELS,
  PERIOD_LABELS,
  orEmpty,
  publishBlockers,
  yearOrNull,
} from '../../lib/writerRules';
import type { WriterDetails } from '../../types/writers';
import { OwnerOnly } from './OwnerOnly';
import {
  PicturesTab,
  QuestionsTab,
  ReferencesTab,
  SectionsTab,
  TimelineTab,
  WorksTab,
} from './WriterParts';

function toggle(list: string[], value: string, on: boolean): string[] {
  return on ? [...list, value] : list.filter((item) => item !== value);
}

function Details({ writer, reload }: { writer: WriterDetails; reload: () => void }) {
  const [form, setForm] = useState({
    name: writer.name,
    fullName: writer.fullName,
    sortName: writer.sortName,
    slug: writer.slug,
    nationality: writer.nationality,
    occupation: writer.occupation,
    intro: writer.intro,
    birthYear: writer.birthYear === null ? '' : String(writer.birthYear),
    deathYear: writer.deathYear === null ? '' : String(writer.deathYear),
    birthLabel: orEmpty(writer.birthLabel),
    deathLabel: orEmpty(writer.deathLabel),
    periods: writer.periods,
    categories: writer.categories,
    featured: writer.featured,
  });
  const { busy, error, done, run } = useAction();
  const [formError, setFormError] = useState<string | null>(null);
  const text = (
    key:
      'name' | 'fullName' | 'sortName' | 'nationality' | 'occupation' | 'birthLabel' | 'deathLabel',
    label: string,
  ) => (
    <div className="admin-field">
      <label htmlFor={`writer-${key}`}>{label}</label>
      <input
        id={`writer-${key}`}
        value={form[key]}
        disabled={busy}
        onChange={(event) => setForm({ ...form, [key]: event.target.value })}
      />
    </div>
  );
  function save(event: React.FormEvent) {
    event.preventDefault();
    const birthYear = yearOrNull(form.birthYear);
    const deathYear = yearOrNull(form.deathYear);
    if (birthYear === undefined || deathYear === undefined) {
      setFormError('Years must be whole numbers, or empty.');
      return;
    }
    setFormError(null);
    void run(async () => {
      await changeWriter(writer.id, {
        ...form,
        birthYear,
        deathYear,
        ...(writer.status === 'PUBLISHED' ? { slug: undefined } : {}),
      });
      reload();
    }, 'Saved.');
  }
  return (
    <form onSubmit={save}>
      {text('name', 'Name (as readers see it)')}
      {text('fullName', 'Full name')}
      {text('sortName', 'Name for A–Z order (surname first)')}
      <div className="admin-field">
        <label htmlFor="writer-slug">Web address</label>
        <input
          id="writer-slug"
          value={form.slug}
          disabled={busy || writer.status === 'PUBLISHED'}
          onChange={(event) => setForm({ ...form, slug: event.target.value })}
        />
        {writer.status === 'PUBLISHED' ? <p className="admin-note">Fixed once published.</p> : null}
      </div>
      {text('nationality', 'Nationality')}
      {text('occupation', 'Occupation')}
      <div className="admin-field">
        <label htmlFor="writer-intro">Short summary (for the writer’s card)</label>
        <textarea
          id="writer-intro"
          rows={3}
          maxLength={1200}
          value={form.intro}
          disabled={busy}
          onChange={(event) => setForm({ ...form, intro: event.target.value })}
        />
      </div>
      <div className="admin-row">
        <div className="admin-field">
          <label htmlFor="writer-birthYear">Birth year</label>
          <input
            id="writer-birthYear"
            value={form.birthYear}
            disabled={busy}
            onChange={(event) => setForm({ ...form, birthYear: event.target.value })}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="writer-deathYear">Death year</label>
          <input
            id="writer-deathYear"
            value={form.deathYear}
            disabled={busy}
            onChange={(event) => setForm({ ...form, deathYear: event.target.value })}
          />
        </div>
      </div>
      {text('birthLabel', 'Birth date as shown (for example, baptised 26 April 1564)')}
      {text('deathLabel', 'Death date as shown')}
      <fieldset>
        <legend>Literary period</legend>
        {Object.entries(PERIOD_LABELS).map(([value, label]) => (
          <label key={value}>
            <input
              type="checkbox"
              checked={form.periods.includes(value)}
              disabled={busy}
              onChange={(event) =>
                setForm({ ...form, periods: toggle(form.periods, value, event.target.checked) })
              }
            />{' '}
            {label}{' '}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Category</legend>
        {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
          <label key={value}>
            <input
              type="checkbox"
              checked={form.categories.includes(value)}
              disabled={busy}
              onChange={(event) =>
                setForm({
                  ...form,
                  categories: toggle(form.categories, value, event.target.checked),
                })
              }
            />{' '}
            {label}{' '}
          </label>
        ))}
      </fieldset>
      <p>
        <label>
          <input
            type="checkbox"
            checked={form.featured}
            disabled={busy}
            onChange={(event) => setForm({ ...form, featured: event.target.checked })}
          />{' '}
          Featured on the homepage
        </label>
      </p>
      {formError || error ? (
        <p role="alert" className="admin-error">
          {formError ?? error}
        </p>
      ) : null}
      {done ? <p role="status">{done}</p> : null}
      <button type="submit" className="admin-button" disabled={busy}>
        Save details
      </button>
    </form>
  );
}

function PublishBar({ writer, reload }: { writer: WriterDetails; reload: () => void }) {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const published = writer.status === 'PUBLISHED';
  const blockers = published ? [] : publishBlockers(writer);
  return (
    <div className="admin-live">
      <p>
        Status:{' '}
        <span className={`admin-badge admin-badge-${writer.status.toLowerCase()}`}>
          {published ? 'Published' : 'Draft'}
        </span>
      </p>
      {blockers.length > 0 ? (
        <ul>
          {blockers.map((blocker) => (
            <li key={blocker}>{blocker}</li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
      <div className="admin-actions">
        <button
          type="button"
          className="admin-button admin-primary"
          disabled={busy || blockers.length > 0}
          onClick={() =>
            void run(async () => {
              await setWriterStatus(writer.id, !published);
              reload();
            })
          }
        >
          {published ? 'Unpublish (hides the writer and the works)' : 'Publish this writer'}
        </button>
        {!published ? (
          <button
            type="button"
            className="admin-button admin-danger"
            disabled={busy}
            onClick={() => {
              if (!window.confirm(`Delete “${writer.name}” and everything in the profile?`)) return;
              void run(async () => {
                await deleteWriter(writer.id);
                router.push('/admin/writers');
              });
            }}
          >
            Delete this draft
          </button>
        ) : null}
      </div>
    </div>
  );
}

const TABS = [
  ['details', 'Details'],
  ['sections', 'Sections'],
  ['pictures', 'Pictures'],
  ['works', 'Works'],
  ['timeline', 'Timeline'],
  ['references', 'References'],
  ['questions', 'Practice questions'],
] as const;

function Editor({ writer, reload }: { writer: WriterDetails; reload: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('details');
  const props = { writer, reload };
  return (
    <>
      <h2>{writer.name}</h2>
      <PublishBar {...props} />
      <div className="admin-tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'is-active' : ''}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'details' ? <Details {...props} /> : null}
      {tab === 'sections' ? <SectionsTab {...props} /> : null}
      {tab === 'pictures' ? <PicturesTab {...props} /> : null}
      {tab === 'works' ? <WorksTab {...props} /> : null}
      {tab === 'timeline' ? <TimelineTab {...props} /> : null}
      {tab === 'references' ? <ReferencesTab {...props} /> : null}
      {tab === 'questions' ? <QuestionsTab {...props} /> : null}
    </>
  );
}

function Load({ id }: { id: string }) {
  const { state, reload } = useAdminLoad(`writer-${id}`, () => getWriter(id));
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
  // The key makes the forms start again from the saved values after every reload.
  return (
    <Editor
      key={`${state.data.id}-${state.data.slug}-${state.data.status}`}
      writer={state.data}
      reload={reload}
    />
  );
}

export function WriterEditor() {
  const id = useSearchParams().get('id');
  return (
    <OwnerOnly title="Writer profile">
      <p>
        <Link href="/admin/writers">← All writers</Link>
      </p>
      {id ? <Load id={id} /> : <p>No writer was chosen.</p>}
    </OwnerOnly>
  );
}

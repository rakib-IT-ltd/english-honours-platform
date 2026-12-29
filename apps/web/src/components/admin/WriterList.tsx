'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAction } from '../../hooks/useAction';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import { createWriter, listWriters } from '../../lib/adminApi';
import { OwnerOnly } from './OwnerOnly';

function AddWriter() {
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [form, setForm] = useState({ name: '', nationality: '', occupation: '', intro: '' });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm({ ...form, [key]: event.target.value });
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    await run(async () => {
      const created = await createWriter(form);
      router.push(`/admin/writers/edit?id=${encodeURIComponent(created.id)}`);
    });
  }
  return (
    <details className="admin-add">
      <summary>Add a writer</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-field">
          <label htmlFor="new-writer-name">Name</label>
          <input id="new-writer-name" required value={form.name} onChange={set('name')} />
        </div>
        <div className="admin-field">
          <label htmlFor="new-writer-nationality">Nationality</label>
          <input
            id="new-writer-nationality"
            required
            value={form.nationality}
            onChange={set('nationality')}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="new-writer-occupation">Occupation</label>
          <input
            id="new-writer-occupation"
            required
            value={form.occupation}
            onChange={set('occupation')}
          />
        </div>
        <div className="admin-field">
          <label htmlFor="new-writer-intro">
            One-paragraph summary (for the writer&apos;s card)
          </label>
          <textarea
            id="new-writer-intro"
            required
            maxLength={1200}
            rows={3}
            value={form.intro}
            onChange={set('intro')}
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
          Writers start as drafts. Fill in the profile on the next screen; readers see nothing until
          you publish.
        </p>
      </form>
    </details>
  );
}

function Writers() {
  const { state, reload } = useAdminLoad('writers', listWriters);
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
  if (state.data.length === 0) return <p>No writers yet. Add the first one above.</p>;
  return (
    <ul className="admin-units">
      {state.data.map((writer) => (
        <li key={writer.id}>
          <Link href={`/admin/writers/edit?id=${encodeURIComponent(writer.id)}`}>
            {writer.name}
          </Link>{' '}
          <span className={`admin-badge admin-badge-${writer.status.toLowerCase()}`}>
            {writer.status === 'PUBLISHED' ? 'Published' : 'Draft'}
          </span>
          {writer.featured ? <span className="admin-note"> · Featured</span> : null}
          <span className="admin-note">
            {' '}
            · {writer.sectionCount} of 15 sections · {writer.workCount} works · {writer.imageCount}{' '}
            pictures
          </span>
        </li>
      ))}
    </ul>
  );
}

export function WriterList() {
  return (
    <OwnerOnly title="Writer profiles">
      <p className="admin-intro">
        Profiles of writers for readers of the library. Everything starts as a draft and goes live
        only when you publish it.
      </p>
      <p>
        <Link href="/admin/writers/suggestions">Reader suggestions about writers</Link>
      </p>
      <AddWriter />
      <Writers />
    </OwnerOnly>
  );
}

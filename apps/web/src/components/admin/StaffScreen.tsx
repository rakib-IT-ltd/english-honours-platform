'use client';

import { BackLink } from '../ui/BackLink';
import { useState } from 'react';
import { useAdminLoad } from '../../hooks/useAdminLoad';
import {
  AdminApiError,
  changeScopes,
  getStaff,
  getStaffOptions,
  inviteEditor,
  staffAction,
} from '../../lib/adminApi';
import type { ScopeChoice, StaffMember, StaffOptions, StaffStatus } from '../../types/admin';
import { AdminGate } from './AdminGate';
import { ScopePicker } from './ScopePicker';
import { useAuth } from '../providers/AppProviders';

const STATUS_TEXT: Record<StaffStatus, string> = {
  PENDING: 'Invited, has not signed in yet',
  ACTIVE: 'Active',
  DISABLED: 'Account switched off',
  REVOKED: 'Removed',
};

const failure = (error: unknown) =>
  error instanceof AdminApiError ? error.message : 'Something went wrong';

function scopeLine(member: StaffMember): string {
  return (
    member.scopes
      .map((scope) =>
        scope.bookId
          ? `${scope.courseCode}: ${scope.bookTitle ?? 'a book'}`
          : `${scope.courseCode} (whole course)`,
      )
      .join('; ') || 'nothing assigned'
  );
}

function Invite({ options, onDone }: { options: StaffOptions; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [scopes, setScopes] = useState<ScopeChoice[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (scopes.length === 0) {
      setError('Choose at least one course or book.');
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const done = await inviteEditor(email.trim(), scopes);
      setMessage(
        `${done.email} is invited. Ask them to create an account with exactly this address, confirm it from the e-mail Firebase sends, and sign in. Then they appear as Active.`,
      );
      setEmail('');
      setScopes([]);
      onDone();
    } catch (problem) {
      setError(failure(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="admin-add">
      <summary>Invite an editor</summary>
      <form onSubmit={(event) => void submit(event)}>
        <div className="admin-field">
          <label htmlFor="invite-email">E-mail address</label>
          <input
            id="invite-email"
            type="email"
            required
            autoComplete="off"
            value={email}
            disabled={busy}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
        <ScopePicker options={options} value={scopes} onChange={setScopes} disabled={busy} />
        {error ? (
          <p role="alert" className="admin-error">
            {error}
          </p>
        ) : null}
        {message ? <p role="status">{message}</p> : null}
        <button type="submit" className="admin-button admin-primary" disabled={busy}>
          {busy ? 'Inviting…' : 'Send invitation'}
        </button>
        <p className="admin-note">
          Editors can write and submit drafts inside what you choose here. They can never publish.
        </p>
      </form>
    </details>
  );
}

function Member({
  member,
  options,
  onChanged,
}: {
  member: StaffMember;
  options: StaffOptions;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [scopes, setScopes] = useState<ScopeChoice[]>(
    member.scopes.map((scope) => ({ courseId: scope.courseId, bookId: scope.bookId })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const live = member.status !== 'REVOKED';

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      setEditing(false);
      onChanged();
    } catch (problem) {
      setError(failure(problem));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className={member.status === 'REVOKED' ? 'is-archived' : undefined}>
      <div className="admin-unit-head">
        <strong>{member.displayName ?? member.email}</strong>
        {member.displayName ? <span className="admin-note">{member.email}</span> : null}
        <span className={`admin-badge admin-staff-${member.status.toLowerCase()}`}>
          {STATUS_TEXT[member.status]}
        </span>
      </div>
      <p className="admin-note">Can edit: {scopeLine(member)}</p>
      {live ? (
        <div className="admin-actions">
          <button
            type="button"
            className="admin-button"
            disabled={busy}
            onClick={() => setEditing((value) => !value)}
          >
            {editing ? 'Close' : 'Change what they can edit'}
          </button>
          {member.status === 'ACTIVE' ? (
            <button
              type="button"
              className="admin-button"
              disabled={busy}
              onClick={() => {
                if (
                  window.confirm(
                    'Switch this whole account off? They will be signed out of everything.',
                  )
                ) {
                  void run(() => staffAction(member.id, 'disable'));
                }
              }}
            >
              Switch account off
            </button>
          ) : null}
          {member.status === 'DISABLED' ? (
            <button
              type="button"
              className="admin-button"
              disabled={busy}
              onClick={() => void run(() => staffAction(member.id, 'enable'))}
            >
              Switch account back on
            </button>
          ) : null}
          <button
            type="button"
            className="admin-button admin-danger"
            disabled={busy}
            onClick={() => {
              const question =
                member.status === 'PENDING'
                  ? 'Cancel this invitation?'
                  : 'Remove this editor? They keep a student account but can no longer edit. Their past work stays in the history.';
              if (window.confirm(question)) void run(() => staffAction(member.id, 'revoke'));
            }}
          >
            {member.status === 'PENDING' ? 'Cancel invitation' : 'Remove editor'}
          </button>
        </div>
      ) : null}
      {editing ? (
        <div>
          <ScopePicker options={options} value={scopes} onChange={setScopes} disabled={busy} />
          <button
            type="button"
            className="admin-button admin-primary"
            disabled={busy || scopes.length === 0}
            onClick={() => void run(() => changeScopes(member.id, scopes))}
          >
            Save
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="admin-error">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function Team() {
  const list = useAdminLoad('staff', getStaff);
  const options = useAdminLoad('staff-options', getStaffOptions);
  const loadedOptions = options.state.status === 'ok' ? options.state.data : null;
  return (
    <>
      <p className="back-button-row">
        <BackLink href="/admin">Back</BackLink>
      </p>
      {options.state.status === 'ok' ? (
        <Invite options={options.state.data} onDone={list.reload} />
      ) : null}
      {list.state.status === 'loading' || list.state.status === 'idle' ? (
        <p role="status">Loading…</p>
      ) : null}
      {list.state.status === 'error' ? <p role="alert">{list.state.error.message}</p> : null}
      {list.state.status === 'ok' && list.state.data.length === 0 ? (
        <p>No editors yet. Use “Invite an editor” to add the first one.</p>
      ) : null}
      {list.state.status === 'ok' && loadedOptions ? (
        <ul className="admin-units">
          {list.state.data.map((member) => (
            <Member
              key={`${member.id}:${member.status}:${member.scopes.length}`}
              member={member}
              options={loadedOptions}
              onChanged={list.reload}
            />
          ))}
        </ul>
      ) : null}
    </>
  );
}

export function StaffScreen() {
  const { me } = useAuth();
  return (
    <AdminGate title="Editorial team">
      {me?.role === 'OWNER' ? <Team /> : <p>Only the Owner manages the team.</p>}
    </AdminGate>
  );
}

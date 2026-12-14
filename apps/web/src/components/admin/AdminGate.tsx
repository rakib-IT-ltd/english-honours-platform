'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageShell } from '../layout/PageShell';
import { useState } from 'react';
import { refreshIdToken, sendVerificationEmail } from '../../lib/auth/authClient';
import { getMe } from '../../lib/meApi';
import { useAuth } from '../providers/AppProviders';

/**
 * For a signed-in person without staff access: how an invited editor gets it. Access is switched on
 * only after the e-mail address is confirmed, so nobody can claim an invitation sent to someone else.
 */
function NoAccess() {
  const { me, setMe } = useAuth();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      await sendVerificationEmail();
      setMessage(
        'A confirmation e-mail was sent. Open the link in it, then come back and press the second button.',
      );
    } catch {
      setMessage('The e-mail could not be sent now. Please wait a few minutes and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    setBusy(true);
    try {
      const token = await refreshIdToken();
      if (!token) throw new Error('signed out');
      const account = await getMe(token);
      setMe(account);
      if (account.role === 'STUDENT') {
        setMessage(
          'Still no editing access. If you were invited, make sure you signed in with the invited address.',
        );
      }
    } catch {
      setMessage('Could not check now. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p>This area is for the editorial team. Your account does not have access.</p>
      <p>
        Invited as an editor? Sign in with the address you were invited at
        {me?.email ? ` (you are signed in as ${me.email})` : ''}
        {me?.emailVerified === false
          ? ', confirm that address from the e-mail we send you, and then check again.'
          : ', then check again.'}
      </p>
      <div className="admin-actions">
        {me?.emailVerified === false ? (
          <button
            type="button"
            className="admin-button"
            disabled={busy}
            onClick={() => void send()}
          >
            Send me the confirmation e-mail
          </button>
        ) : null}
        <button type="button" className="admin-button" disabled={busy} onClick={() => void check()}>
          Check my access again
        </button>
      </div>
      {message ? <p role="status">{message}</p> : null}
    </>
  );
}

/**
 * Every admin screen sits inside this. Only signed-in staff (Owner or Editor) see the content;
 * this is a convenience for the screen, and the server refuses everyone else on its own.
 */
export function AdminGate({ title, children }: { title: string; children: ReactNode }) {
  const { status, me } = useAuth();

  let body: ReactNode;
  if (status === 'disabled') {
    body = <p>The admin area needs the website to be connected to the API.</p>;
  } else if (status === 'loading' || (status === 'signedIn' && me === null)) {
    body = <p role="status">Loading…</p>;
  } else if (status === 'signedOut') {
    body = (
      <p>
        Please <Link href="/login">sign in</Link> with your staff account.
      </p>
    );
  } else if (me && me.role !== 'OWNER' && me.role !== 'EDITOR') {
    body = <NoAccess />;
  } else {
    body = children;
  }

  return (
    <PageShell>
      <main className="admin-page" id="main">
        <h1>{title}</h1>
        {body}
      </main>
    </PageShell>
  );
}

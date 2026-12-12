'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { PageShell } from '../layout/PageShell';
import { useAuth } from '../providers/AppProviders';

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
    body = <p>This area is for the editorial team. Your account does not have access.</p>;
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

'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../providers/AppProviders';
import { AdminGate } from './AdminGate';

/** A staff screen that only the Owner may use (the server refuses everyone else regardless). */
export function OwnerOnly({ title, children }: { title: string; children: ReactNode }) {
  const { me } = useAuth();
  return (
    <AdminGate title={title}>
      {me?.role === 'OWNER' ? children : <p>Only the Owner can manage writer profiles.</p>}
    </AdminGate>
  );
}

'use client';

import type { ReactNode } from 'react';
import { useAuth } from '../providers/AppProviders';
import { AdminGate } from './AdminGate';

/** A staff screen that only the Owner may use (the server refuses everyone else regardless). */
export function OwnerOnly({
  title,
  children,
  message = 'Only the Owner can manage writer profiles.',
}: {
  title: string;
  children: ReactNode;
  message?: string;
}) {
  const { me } = useAuth();
  return <AdminGate title={title}>{me?.role === 'OWNER' ? children : <p>{message}</p>}</AdminGate>;
}

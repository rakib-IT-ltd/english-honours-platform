import type { PublicationStatus } from '../types/admin';

export const PUBLICATION_LABELS: Record<PublicationStatus, string> = {
  DRAFT: 'Draft (hidden from students)',
  IN_REVIEW: 'In review (hidden from students)',
  APPROVED: 'Approved (hidden from students)',
  PUBLISHED: 'Published (visible to students)',
};

export const PUBLICATION_ORDER: readonly PublicationStatus[] = [
  'DRAFT',
  'IN_REVIEW',
  'APPROVED',
  'PUBLISHED',
];

/** The fields of `current` that differ from `original`: only these are sent, so nothing else is touched. */
export function changedFields<T extends object>(original: T, current: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(current) as (keyof T)[]) {
    if (current[key] !== original[key]) out[key] = current[key];
  }
  return out;
}

/** The text of a form box as the server stores it: empty becomes none. */
export const orNull = (value: string): string | null => (value.trim() === '' ? null : value);

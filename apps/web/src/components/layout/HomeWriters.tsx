'use client';

import Link from 'next/link';
import { useApiItem } from '../../hooks/useApiItem';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { writersHref } from '../../lib/routes';
import type { WriterLibrary } from '../../types/writersPublic';
import { WriterCard } from '../writers/WriterCard';

const SHOWN = 4;

/** Featured writers on the home page; shows nothing until a writer profile has been published. */
export function HomeWriters() {
  const base = getApiBaseUrl();
  const found = useApiItem<WriterLibrary>(base ? buildApiUrl(base, 'writers') : null);
  // A reply of an unexpected shape just hides the section: the home page works without it.
  if (
    found.status !== 'ok' ||
    !Array.isArray(found.data.writers) ||
    found.data.writers.length === 0
  ) {
    return null;
  }
  const featured = found.data.writers.filter((writer) => writer.featured);
  const cards = (featured.length > 0 ? featured : found.data.writers).slice(0, SHOWN);
  return (
    <section className="home-writers" aria-labelledby="home-writers-title">
      <h2 id="home-writers-title" lang="en">
        Writer profiles
      </h2>
      <ul className="writer-grid">
        {cards.map((writer) => (
          <WriterCard key={writer.id} writer={writer} />
        ))}
      </ul>
      <p>
        <Link href={writersHref()}>View all writers</Link>
      </p>
    </section>
  );
}

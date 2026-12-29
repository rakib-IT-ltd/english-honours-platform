'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useApiItem } from '../../hooks/useApiItem';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { bookHref, writerHref } from '../../lib/routes';
import { CERTAINTY_LABELS, GENRE_LABELS, WORK_SECTION_LABELS } from '../../lib/writerRules';
import type { WriterWorkData } from '../../types/writersPublic';
import { PageShell } from '../layout/PageShell';
import { WriterSuggest } from './WriterSuggest';
import { RichBody } from './writerView';

export function WriterWork() {
  const params = useSearchParams();
  const writer = params.get('writer');
  const work = params.get('work');
  const base = getApiBaseUrl();
  const found = useApiItem<WriterWorkData>(
    base && writer && work
      ? buildApiUrl(base, `writers/${encodeURIComponent(writer)}/works/${encodeURIComponent(work)}`)
      : null,
  );
  const back = writer
    ? { href: writerHref(writer), label: 'Back to the writer' }
    : { href: '/writers', label: 'All writers' };
  return (
    <PageShell back={back}>
      <main className="form-page wide writer-page" id="main">
        {found.status === 'ok' ? (
          <>
            <h1>{found.data.title}</h1>
            <p>
              <Link href={writerHref(found.data.writer.slug)}>{found.data.writer.name}</Link> ·{' '}
              {GENRE_LABELS[found.data.genre] ?? found.data.genre}
              {found.data.publicationInfo ? ` · ${found.data.publicationInfo}` : ''}
              {found.data.certainty !== 'ESTABLISHED'
                ? ` (${(CERTAINTY_LABELS[found.data.certainty] ?? '').toLowerCase()} date)`
                : ''}
            </p>
            {found.data.summary ? <p>{found.data.summary}</p> : null}
            {found.data.bookId ? (
              <p>
                <Link href={bookHref(found.data.bookId)}>Study this text in the library</Link>
              </p>
            ) : null}
            {found.data.sections.map((section) => (
              <section key={section.key} aria-labelledby={`w-${section.key}`}>
                <h2 id={`w-${section.key}`}>{WORK_SECTION_LABELS[section.key] ?? section.key}</h2>
                <RichBody html={section.html} text={section.text} />
              </section>
            ))}
            <WriterSuggest writerSlug={found.data.writer.slug} workSlug={found.data.slug} />
          </>
        ) : found.status === 'error' || !writer || !work ? (
          <p role="alert" className="form-error">
            This work was not found. <Link href="/writers">See all writers</Link>
          </p>
        ) : (
          <p role="status" className="muted">
            Loading…
          </p>
        )}
      </main>
    </PageShell>
  );
}

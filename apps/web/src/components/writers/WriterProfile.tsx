'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useApiItem } from '../../hooks/useApiItem';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { bookHref, writerWorkHref } from '../../lib/routes';
import {
  CATEGORY_LABELS,
  CERTAINTY_LABELS,
  GENRE_LABELS,
  PERIOD_LABELS,
  QUESTION_TYPE_LABELS,
  SECTION_LABELS,
} from '../../lib/writerRules';
import type { WriterProfileData } from '../../types/writersPublic';
import { PageShell } from '../layout/PageShell';
import { WriterGallery } from './WriterGallery';
import { WriterSuggest } from './WriterSuggest';
import { RichBody, WriterFigure, lifeSpan } from './writerView';

function Profile({ writer }: { writer: WriterProfileData }) {
  const portrait = writer.images.find((image) => image.isPrimary);
  const galleryImages = writer.images.filter((image) => image.inGallery);
  const life = lifeSpan(writer);
  const genres = [...new Set(writer.works.map((work) => work.genre))];

  const nav: { id: string; label: string }[] = [
    ...writer.sections.map((section) => ({
      id: `s-${section.key}`,
      label: SECTION_LABELS[section.key] ?? section.key,
    })),
    ...(writer.works.length > 0 ? [{ id: 'works', label: 'Works' }] : []),
    ...(writer.timeline.length > 0 ? [{ id: 'timeline', label: 'Timeline' }] : []),
    ...(galleryImages.length > 0 ? [{ id: 'gallery', label: 'Gallery' }] : []),
    ...(writer.examQuestions.length > 0 ? [{ id: 'practice', label: 'Practice questions' }] : []),
    ...(writer.references.length > 0 ? [{ id: 'references', label: 'References' }] : []),
  ];

  return (
    <main className="form-page wide writer-page" id="main">
      <header className="writer-head">
        {portrait ? <WriterFigure image={portrait} /> : null}
        <div>
          <h1>{writer.name}</h1>
          {writer.fullName !== writer.name ? <p className="muted">{writer.fullName}</p> : null}
          {life ? <p>{life}</p> : null}
          <p>
            {writer.nationality} · {writer.occupation}
          </p>
          <p className="writer-tags">
            {[
              ...writer.periods.map((value) => PERIOD_LABELS[value] ?? value),
              ...writer.categories.map((value) => CATEGORY_LABELS[value] ?? value),
            ].join(' · ')}
          </p>
        </div>
      </header>

      {nav.length > 1 ? (
        <nav className="writer-toc" aria-label="On this page">
          <ul>
            {nav.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`}>{item.label}</a>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}

      {writer.sections.map((section) => {
        const inside = writer.images.filter(
          (image) => image.sectionKey === section.key && !image.isPrimary,
        );
        return (
          <section key={section.key} id={`s-${section.key}`} aria-labelledby={`h-${section.key}`}>
            <h2 id={`h-${section.key}`}>{SECTION_LABELS[section.key] ?? section.key}</h2>
            <RichBody html={section.html} text={section.text} />
            {inside.map((image) => (
              <WriterFigure key={image.id} image={image} />
            ))}
          </section>
        );
      })}

      {writer.works.length > 0 ? (
        <section id="works" aria-labelledby="h-works">
          <h2 id="h-works">Works</h2>
          {genres.map((genre) => (
            <div key={genre}>
              <h3>{GENRE_LABELS[genre] ?? genre}</h3>
              <ul className="writer-works">
                {writer.works
                  .filter((work) => work.genre === genre)
                  .map((work) => (
                    <li key={work.id}>
                      <Link href={writerWorkHref(writer.slug, work.slug)}>{work.title}</Link>
                      {work.publicationInfo ? (
                        <span className="muted"> — {work.publicationInfo}</span>
                      ) : null}
                      {work.certainty !== 'ESTABLISHED' ? (
                        <span className="muted">
                          {' '}
                          ({(CERTAINTY_LABELS[work.certainty] ?? '').toLowerCase()} date)
                        </span>
                      ) : null}
                      {work.summary ? <p>{work.summary}</p> : null}
                      {work.bookId ? (
                        <p>
                          <Link href={bookHref(work.bookId)}>Study this text in the library</Link>
                        </p>
                      ) : null}
                    </li>
                  ))}
              </ul>
            </div>
          ))}
        </section>
      ) : null}

      {writer.timeline.length > 0 ? (
        <section id="timeline" aria-labelledby="h-timeline">
          <h2 id="h-timeline">Timeline</h2>
          <ol className="writer-timeline">
            {writer.timeline.map((event) => (
              <li key={event.id}>
                <strong>{event.yearLabel}</strong> {event.text}
                {event.certainty !== 'ESTABLISHED' ? (
                  <span className="writer-certainty">
                    {' '}
                    {CERTAINTY_LABELS[event.certainty] ?? event.certainty} date
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {galleryImages.length > 0 ? (
        <section id="gallery" aria-labelledby="h-gallery">
          <h2 id="h-gallery">Historical gallery</h2>
          <WriterGallery images={galleryImages} />
        </section>
      ) : null}

      {writer.examQuestions.length > 0 ? (
        <section id="practice" aria-labelledby="h-practice">
          <h2 id="h-practice">Practice questions</h2>
          <ul className="writer-questions">
            {writer.examQuestions.map((item) => (
              <li key={item.id}>
                <span className="writer-certainty">
                  {item.sourceVerified
                    ? 'Previous examination question'
                    : `Practice question · ${QUESTION_TYPE_LABELS[item.type] ?? item.type}`}
                </span>
                <p>{item.question}</p>
                {item.sourceVerified && item.sourceNote ? (
                  <p className="muted">Source: {item.sourceNote}</p>
                ) : null}
                {item.answerNotes ? (
                  <details>
                    <summary>Notes for an answer</summary>
                    <p>{item.answerNotes}</p>
                  </details>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {writer.references.length > 0 ? (
        <section id="references" aria-labelledby="h-references">
          <h2 id="h-references">References</h2>
          <ol>
            {writer.references.map((reference) => (
              <li key={reference.id}>
                {reference.citation}
                {reference.url ? (
                  <>
                    {' '}
                    <a href={reference.url} rel="noopener noreferrer" target="_blank">
                      Link
                    </a>
                  </>
                ) : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <WriterSuggest writerSlug={writer.slug} />
    </main>
  );
}

export function WriterProfile() {
  const slug = useSearchParams().get('slug');
  const base = getApiBaseUrl();
  const found = useApiItem<WriterProfileData>(
    base && slug ? buildApiUrl(base, `writers/${encodeURIComponent(slug)}`) : null,
  );
  return (
    <PageShell back={{ href: '/writers', label: 'All writers' }}>
      {found.status === 'ok' ? (
        <Profile writer={found.data} />
      ) : (
        <main className="form-page" id="main">
          {found.status === 'error' || !slug ? (
            <p role="alert" className="form-error">
              This writer was not found. <Link href="/writers">See all writers</Link>
            </p>
          ) : (
            <p role="status" className="muted">
              Loading…
            </p>
          )}
        </main>
      )}
    </PageShell>
  );
}

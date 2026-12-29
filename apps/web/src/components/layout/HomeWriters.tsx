'use client';

import Link from 'next/link';
import { useApiItem } from '../../hooks/useApiItem';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { STRINGS } from '../../lib/i18n';
import { pictureUrl } from '../../lib/richText';
import { writerHref, writersHref } from '../../lib/routes';
import { CATEGORY_LABELS, PERIOD_LABELS } from '../../lib/writerRules';
import type { WriterLibrary } from '../../types/writersPublic';
import { useLanguage } from '../providers/AppProviders';
import { BookIcon } from './HomeIcons';
import { lifeSpan } from '../writers/writerView';

const SHOWN = 4;

/** Featured writers on the home page; shows nothing until a writer profile has been published. */
export function HomeWriters() {
  const { language } = useLanguage();
  const t = STRINGS[language];
  const base = getApiBaseUrl();
  const found = useApiItem<WriterLibrary>(base ? buildApiUrl(base, 'writers') : null);
  // While loading, on an error, or for a reply of an unexpected shape the section is hidden: the
  // home page works without it.
  if (found.status !== 'ok' || !Array.isArray(found.data.writers)) return null;
  if (found.data.writers.length === 0) {
    // Nothing is published yet: keep the place in the design, with no invented content.
    return (
      <section className="home-writers" aria-labelledby="home-writers-title">
        <h2 id="home-writers-title" className="home-heading">
          <BookIcon />
          {t.writersTitle}
        </h2>
        <p className="home-writers-sub">{t.writersSoon}</p>
      </section>
    );
  }
  const featured = found.data.writers.filter((writer) => writer.featured);
  const cards = (featured.length > 0 ? featured : found.data.writers).slice(0, SHOWN);
  return (
    <section className="home-writers" aria-labelledby="home-writers-title">
      <h2 id="home-writers-title" className="home-heading">
        <BookIcon />
        {t.writersTitle}
      </h2>
      <p className="home-writers-sub">{t.writersSub}</p>
      <ul className="home-writer-grid">
        {cards.map((writer) => {
          const life = lifeSpan(writer);
          const tag = writer.periods[0]
            ? (PERIOD_LABELS[writer.periods[0]] ?? writer.periods[0])
            : writer.categories[0]
              ? (CATEGORY_LABELS[writer.categories[0]] ?? writer.categories[0])
              : '';
          return (
            <li key={writer.id}>
              <Link href={writerHref(writer.slug)} className="home-writer">
                {writer.portrait ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={pictureUrl(writer.portrait.path)}
                    alt={writer.portrait.altText ?? ''}
                    loading="lazy"
                  />
                ) : (
                  <span className="home-writer-initial" aria-hidden="true">
                    {writer.name.charAt(0)}
                  </span>
                )}
                <strong>{writer.name}</strong>
                {life ? <span className="home-writer-life">{life}</span> : null}
                {tag ? <span className="home-writer-tag">{tag}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="home-writers-more">
        <Link href={writersHref()} className="home-all-button">
          {t.writersAll} →
        </Link>
      </p>
    </section>
  );
}

'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useApiItem } from '../../hooks/useApiItem';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import {
  bookHref,
  searchHref,
  studyReadHref,
  studyResourceHref,
  writerHref,
  writerWorkHref,
} from '../../lib/routes';
import { SEARCH_TEXT } from '../../lib/searchText';
import { STUDY_TEXT } from '../../lib/studyText';
import { titleFor } from '../../types/academic';
import type { SearchItem, SearchResults } from '../../types/search';
import { RESOURCES } from '../../types/study';
import { useLanguage } from '../providers/AppProviders';
import { PageShell } from '../layout/PageShell';

const MIN_LETTERS = 2;

/** Where a found unit lives: the book's question list for questions, else the section's tab. */
export function itemHref(item: SearchItem): string {
  // A Studio section (kind NOTES) opens as the section itself; "notes" is the student's own notes tab.
  const slug =
    item.kind === 'NOTES'
      ? undefined
      : RESOURCES.find((resource) => resource.kind === item.kind)?.slug;
  if (item.kind === 'QUESTION_ANSWER' && item.isQuestionBank) {
    return studyResourceHref(item.bookId, slug ?? 'qa');
  }
  return studyReadHref(item.bookId, item.sectionId, slug);
}

/** Search over the published books, their parts and the study material. */
export function SearchView() {
  const { language } = useLanguage();
  const t = SEARCH_TEXT[language];
  const study = STUDY_TEXT[language];
  const bn = language === 'bn';
  const router = useRouter();
  const params = useSearchParams();
  const query = (params.get('q') ?? '').trim();
  const [typed, setTyped] = useState(query);
  const base = getApiBaseUrl();
  const enough = [...query].length >= MIN_LETTERS;
  const found = useApiItem<SearchResults>(
    base && enough ? buildApiUrl(base, 'search', { q: query }) : null,
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    router.push(searchHref(typed));
  }

  const results = found.status === 'ok' ? found.data : null;
  // Older servers do not send writers or works; treat them as none.
  const writers = results?.writers ?? [];
  const works = results?.works ?? [];
  const empty =
    results &&
    results.books.length +
      results.sections.length +
      results.items.length +
      writers.length +
      works.length ===
      0;

  return (
    <PageShell back={{ href: '/', label: t.back }}>
      <main className="form-page wide" id="main">
        <h1>{t.title}</h1>
        <p>{t.intro}</p>
        <form className="search-form" role="search" onSubmit={submit}>
          <label htmlFor="search-box">{t.label}</label>
          <div className="search-row">
            <input
              id="search-box"
              type="search"
              value={typed}
              maxLength={80}
              placeholder={t.placeholder}
              onChange={(event) => setTyped(event.target.value)}
            />
            <button type="submit" className="primary-button">
              {t.button}
            </button>
          </div>
        </form>

        {!base ? (
          <p role="status" className="notice">
            {t.notConnected}
          </p>
        ) : query && !enough ? (
          <p role="status" className="muted">
            {t.tooShort}
          </p>
        ) : found.status === 'loading' ? (
          <p role="status" className="muted">
            {t.searching}
          </p>
        ) : found.status === 'error' ? (
          <p role="alert" className="form-error">
            {t.error}
          </p>
        ) : empty ? (
          <p role="status" className="muted">
            {t.none}
          </p>
        ) : results ? (
          <div className="search-results">
            {writers.length > 0 ? (
              <section aria-labelledby="search-writers" lang="en">
                <h2 id="search-writers">Writers</h2>
                <ul className="search-list">
                  {writers.map((writer) => (
                    <li key={writer.slug}>
                      <Link href={writerHref(writer.slug)}>{writer.name}</Link>
                      <span className="muted">
                        {' '}
                        — {writer.nationality} {writer.occupation.toLowerCase()}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {works.length > 0 ? (
              <section aria-labelledby="search-works" lang="en">
                <h2 id="search-works">Works of writers</h2>
                <ul className="search-list">
                  {works.map((work) => (
                    <li key={`${work.writerSlug}/${work.slug}`}>
                      <Link href={writerWorkHref(work.writerSlug, work.slug)}>{work.title}</Link>
                      <span className="muted"> — {work.writerName}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {results.books.length > 0 ? (
              <section aria-labelledby="search-books">
                <h2 id="search-books">{t.books}</h2>
                <ul className="search-list">
                  {results.books.map((book) => (
                    <li key={book.id}>
                      <Link href={bookHref(book.id)}>{titleFor(book, bn)}</Link>
                      {book.author ? <span className="muted"> — {book.author}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {results.sections.length > 0 ? (
              <section aria-labelledby="search-sections">
                <h2 id="search-sections">{t.sections}</h2>
                <ul className="search-list">
                  {results.sections.map((section) => (
                    <li key={section.id}>
                      <Link href={studyReadHref(section.bookId, section.id)}>
                        {titleFor(section, bn)}
                      </Link>
                      <span className="muted">
                        {' '}
                        {t.inBook}{' '}
                        {titleFor(
                          { titleEn: section.bookTitleEn, titleBn: section.bookTitleBn },
                          bn,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            {results.items.length > 0 ? (
              <section aria-labelledby="search-material">
                <h2 id="search-material">{t.material}</h2>
                <ul className="search-list">
                  {results.items.map((item) => (
                    <li key={item.itemId}>
                      <Link href={itemHref(item)}>{item.snippet}</Link>
                      <span className="muted search-where">
                        {item.kind === 'NOTES'
                          ? null
                          : (study.resourceNames[item.kind] ?? item.kind)}
                        {item.kind === 'QUESTION_ANSWER'
                          ? ` · ${item.field === 'note' ? t.inAnswer : t.inQuestion}`
                          : ''}
                        {' · '}
                        {titleFor({ titleEn: item.bookTitleEn, titleBn: item.bookTitleBn }, bn)}
                        {item.isQuestionBank
                          ? ''
                          : ` · ${titleFor({ titleEn: item.sectionTitleEn, titleBn: item.sectionTitleBn }, bn)}`}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </div>
        ) : null}
      </main>
    </PageShell>
  );
}

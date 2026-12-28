'use client';

import { useState } from 'react';
import { useApiItem } from '../../hooks/useApiItem';
import { buildApiUrl, getApiBaseUrl } from '../../lib/api';
import { CATEGORY_LABELS, PERIOD_LABELS } from '../../lib/writerRules';
import type { WriterLibrary } from '../../types/writersPublic';
import { PageShell } from '../layout/PageShell';
import { WriterCard } from './WriterCard';

interface Filters {
  q: string;
  period: string;
  category: string;
  nationality: string;
  letter: string;
  featured: string;
  recent: string;
}
const NONE: Filters = {
  q: '',
  period: '',
  category: '',
  nationality: '',
  letter: '',
  featured: '',
  recent: '',
};

/** The library of writer profiles: search by name, filter by period, category, nationality or letter. */
export function WritersLibrary() {
  const [filters, setFilters] = useState(NONE);
  const [typed, setTyped] = useState('');
  const base = getApiBaseUrl();
  const found = useApiItem<WriterLibrary>(
    base ? buildApiUrl(base, 'writers', { ...filters }) : null,
  );
  const [facets, setFacets] = useState<WriterLibrary['facets'] | null>(null);
  if (found.status === 'ok' && facets === null) setFacets(found.data.facets);
  const set = (key: keyof Filters) => (event: { target: { value: string } }) =>
    setFilters({ ...filters, [key]: event.target.value });
  const toggle = (key: 'featured' | 'recent') =>
    setFilters({ ...filters, [key]: filters[key] ? '' : 'true' });
  const filtered = Object.values(filters).some(Boolean);

  return (
    <PageShell back={{ href: '/', label: 'Back to home' }}>
      <main className="form-page wide" id="main">
        <h1>Writers</h1>
        <p lang="en">
          Profiles of English-language writers: their lives, works, ideas and place in literary
          history.
        </p>
        <form
          className="search-form"
          role="search"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters({ ...filters, q: typed.trim() });
          }}
        >
          <label htmlFor="writer-search">Search by name</label>
          <div className="search-row">
            <input
              id="writer-search"
              type="search"
              value={typed}
              maxLength={80}
              placeholder="For example, Shakespeare"
              onChange={(event) => setTyped(event.target.value)}
            />
            <button type="submit" className="primary-button">
              Search
            </button>
          </div>
        </form>

        {facets ? (
          <div className="writer-filters">
            <label>
              Literary period{' '}
              <select value={filters.period} onChange={set('period')}>
                <option value="">All periods</option>
                {facets.periods.map((item) => (
                  <option key={item.value} value={item.value}>
                    {PERIOD_LABELS[item.value] ?? item.value} ({item.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Category{' '}
              <select value={filters.category} onChange={set('category')}>
                <option value="">All categories</option>
                {facets.categories.map((item) => (
                  <option key={item.value} value={item.value}>
                    {CATEGORY_LABELS[item.value] ?? item.value} ({item.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              Nationality{' '}
              <select value={filters.nationality} onChange={set('nationality')}>
                <option value="">All</option>
                {facets.nationalities.map((item) => (
                  <option key={item.value} value={item.value}>
                    {item.value} ({item.count})
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={filters.featured === 'true'}
                onChange={() => toggle('featured')}
              />{' '}
              Featured
            </label>
            <label>
              <input
                type="checkbox"
                checked={filters.recent === 'true'}
                onChange={() => toggle('recent')}
              />{' '}
              Recently added
            </label>
            {filtered ? (
              <button
                type="button"
                className="writer-clear"
                onClick={() => {
                  setFilters(NONE);
                  setTyped('');
                }}
              >
                Clear
              </button>
            ) : null}
          </div>
        ) : null}
        {facets && facets.letters.length > 0 ? (
          <nav className="writer-letters" aria-label="Writers A to Z">
            {facets.letters.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={filters.letter === item.value}
                onClick={() =>
                  setFilters({
                    ...filters,
                    letter: filters.letter === item.value ? '' : item.value,
                  })
                }
              >
                {item.value}
              </button>
            ))}
          </nav>
        ) : null}

        {!base ? (
          <p role="status" className="notice">
            The library is not connected right now.
          </p>
        ) : found.status === 'loading' ? (
          <p role="status" className="muted">
            Loading…
          </p>
        ) : found.status === 'error' ? (
          <p role="alert" className="form-error">
            The writers could not be loaded. Please try again.
          </p>
        ) : found.status === 'ok' && found.data.writers.length === 0 ? (
          <p role="status" className="muted">
            {filtered
              ? 'No writer matches this search.'
              : 'No writer profiles have been published yet.'}
          </p>
        ) : found.status === 'ok' ? (
          <ul className="writer-grid">
            {found.data.writers.map((writer) => (
              <WriterCard key={writer.id} writer={writer} />
            ))}
          </ul>
        ) : null}
      </main>
    </PageShell>
  );
}

'use client';

import { useEffect } from 'react';
import { useApiItem } from './useApiItem';
import { useApiList } from './useApiList';
import { buildApiUrl, getApiBaseUrl } from '../lib/api';
import { forgetSections, savedSectionIdsOfBook } from '../lib/studyCache';
import type { BookDetail } from '../types/academic';
import type { SectionSummary } from '../types/study';

/** The book and its published sections. `connected` is false when no API is configured. */
export function useStudyBook(bookId: string) {
  const base = getApiBaseUrl();
  const id = encodeURIComponent(bookId);
  const book = useApiItem<BookDetail>(base && bookId ? buildApiUrl(base, `books/${id}`) : null);
  const sections = useApiList<SectionSummary>(
    base && bookId ? buildApiUrl(base, `books/${id}/sections`) : null,
  );
  useEffect(() => {
    if (!base || !bookId) return;
    const known = savedSectionIdsOfBook(bookId);
    if (known.length === 0) return; // nothing saved on this device, nothing to check
    const controller = new AbortController();
    const url = buildApiUrl(base, `sync/books/${id}/manifest`, { known: known.join(',') });
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) return forgetSections(known); // the book is no longer public
        if (!response.ok) return;
        const body = (await response.json()) as { removed?: unknown };
        if (Array.isArray(body.removed)) {
          forgetSections(
            body.removed.filter((value): value is string => typeof value === 'string'),
          );
        }
      })
      .catch(() => undefined); // offline: keep what is saved
    return () => controller.abort();
  }, [base, bookId, id]);

  return { connected: Boolean(base), book, sections };
}

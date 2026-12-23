'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { buildApiUrl, getApiBaseUrl } from '../lib/api';
import { forgetSections, readSavedSection, saveSection } from '../lib/studyCache';
import type { SectionDetail } from '../types/study';
import type { ItemState } from './useApiItem';

type Answer =
  | { id: string; kind: 'live'; data: SectionDetail }
  | { id: string; kind: 'gone' } // the server says it is no longer published
  | { id: string; kind: 'unreachable' }; // network or server trouble

const noSubscription = () => () => undefined;

/**
 * One published section. A saved copy (if any) shows at once; the server is always asked as well and
 * its answer replaces the copy. If the server says the section is no longer published the copy is
 * deleted; if the server cannot be reached the saved copy stays on screen and `offline` is true.
 */
export function useCachedSection(sectionId: string): {
  state: ItemState<SectionDetail>;
  offline: boolean;
  /** Asks the server again (after the Owner publishes a change). */
  refresh: () => void;
} {
  const base = getApiBaseUrl();
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [round, setRound] = useState(0);
  const refresh = useCallback(() => setRound((value) => value + 1), []);
  // False while rendering on the server and during hydration, so both render the same thing.
  const onDevice = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  );

  useEffect(() => {
    if (!base || !sectionId) return;
    const controller = new AbortController();
    const url = buildApiUrl(base, `sections/${encodeURIComponent(sectionId)}`);
    fetch(url, { signal: controller.signal })
      .then(async (response) => {
        if (response.status === 404) {
          forgetSections([sectionId]);
          setAnswer({ id: sectionId, kind: 'gone' });
          return;
        }
        if (!response.ok) throw new Error(`status ${response.status}`);
        const data = (await response.json()) as SectionDetail;
        saveSection(data);
        setAnswer({ id: sectionId, kind: 'live', data });
      })
      .catch(() => {
        if (!controller.signal.aborted) setAnswer({ id: sectionId, kind: 'unreachable' });
      });
    return () => controller.abort();
  }, [base, sectionId, round]);

  const mine = answer && answer.id === sectionId ? answer : null;
  const saved = useMemo(
    () => (onDevice && sectionId ? readSavedSection(sectionId) : null),
    // re-read after the server's answer, which may have saved or deleted the copy
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onDevice, sectionId, mine],
  );

  if (!base || !sectionId) return { state: { status: 'idle' }, offline: false, refresh };
  if (mine?.kind === 'live')
    return { state: { status: 'ok', data: mine.data }, offline: false, refresh };
  if (mine?.kind === 'gone') return { state: { status: 'error' }, offline: false, refresh };
  if (saved)
    return { state: { status: 'ok', data: saved }, offline: mine?.kind === 'unreachable', refresh };
  return { state: mine ? { status: 'error' } : { status: 'loading' }, offline: false, refresh };
}

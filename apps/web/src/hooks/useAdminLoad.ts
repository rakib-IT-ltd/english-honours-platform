import { useCallback, useEffect, useState } from 'react';
import { AdminApiError } from '../lib/adminApi';

export type AdminState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ok'; data: T }
  | { status: 'error'; error: AdminApiError };

/**
 * Loads something from the admin API. `key` says what is being loaded (null: nothing yet) and
 * `reload()` fetches it again, e.g. after a save. While a new load runs the screen is "loading".
 */
export function useAdminLoad<T>(
  key: string | null,
  load: () => Promise<T>,
): { state: AdminState<T>; reload: () => void } {
  const [round, setRound] = useState(0);
  const [done, setDone] = useState<{ id: string; result: AdminState<T> } | null>(null);
  const id = key === null ? null : `${key}#${round}`;

  useEffect(() => {
    if (id === null) return;
    let cancelled = false;
    load()
      .then((data) => {
        if (!cancelled) setDone({ id, result: { status: 'ok', data } });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const wrapped =
          error instanceof AdminApiError ? error : new AdminApiError(0, 'Something went wrong');
        setDone({ id, result: { status: 'error', error: wrapped } });
      });
    return () => {
      cancelled = true;
    };
    // `load` is recreated on every render; `id` already says when to load again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const reload = useCallback(() => setRound((value) => value + 1), []);
  if (id === null) return { state: { status: 'idle' }, reload };
  return { state: done?.id === id ? done.result : { status: 'loading' }, reload };
}

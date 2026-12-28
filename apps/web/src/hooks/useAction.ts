import { useCallback, useState } from 'react';
import { AdminApiError } from '../lib/adminApi';

/** Runs one save/delete at a time and keeps its "busy" flag and readable error for the screen. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = useCallback(async (job: () => Promise<unknown>, message?: string) => {
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      await job();
      if (message) setDone(message);
      return true;
    } catch (problem) {
      setError(problem instanceof AdminApiError ? problem.message : 'Something went wrong');
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, done, run };
}

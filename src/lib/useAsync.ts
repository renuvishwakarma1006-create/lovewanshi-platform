import { useCallback, useEffect, useState } from 'react';
import { publicError } from '@/lib/errors';

/** Lists that were opened before: shown again at once while the fresh list is on its way. Emptied when someone signs in or out. */
const kept = new Map<string, unknown>();
export const forgetLists = () => kept.clear();
/** `keep`: a name for a list that may be shown from memory first. Only for lists, never for a form that is filled from the answer. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[] = [], keep?: string) {
  const [data, setData] = useState<T | null>(() => (keep && (kept.get(keep) as T)) || null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!data);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps);
  const reload = useCallback(async () => {
    setLoading(!(keep && kept.has(keep))); setError('');
    try { const fresh = await run(); if (keep) kept.set(keep, fresh); setData(fresh); } catch (e) { setError(publicError(e)); } finally { setLoading(false); }
  }, [run, keep]);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, loading, reload, setData };
}

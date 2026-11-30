import { useCallback, useEffect, useState } from 'react';
import { request } from '../services/api';
export function useData(path, { refreshOnFocus = false } = {}) {
  const [state, setState] = useState({ path, data: null, error: null, loading: Boolean(path) });
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(current => current + 1), []);
  useEffect(() => {
    if (!path || !refreshOnFocus) return;
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [path, refreshOnFocus, reload]);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    setState(current => current.path === path ? { ...current, error: null, loading: true } : { path, data: null, error: null, loading: true });
    request(path, { signal: controller.signal }).then(
      data => setState({ path, data, error: null, loading: false }),
      error => { if (!controller.signal.aborted) setState({ path, data: null, error, loading: false }); },
    );
    return () => controller.abort();
  }, [path, revision]);
  return { ...(state.path === path ? state : { data: null, error: null, loading: Boolean(path) }), reload };
}

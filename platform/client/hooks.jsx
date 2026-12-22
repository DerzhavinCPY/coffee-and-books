import React, { useCallback, useEffect, useRef, useState } from 'react';
import { request } from './http.mjs';

export function useApi(path) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState({ data: null, loading: true, error: null, meta: null });
  useEffect(() => {
    const controller = new AbortController();
    setState(previous => ({ ...previous, loading: true, error: null }));
    request(path, { signal: controller.signal }).then(
      result => { if (!controller.signal.aborted) setState({ data: result.data, meta: result.meta, loading: false, error: null }); },
      error => { if (error.name !== 'AbortError' && !controller.signal.aborted) setState(previous => ({ ...previous, loading: false, error })); },
    );
    return () => controller.abort();
  }, [path, revision]);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  return { ...state, reload };
}

export function useSubmission() {
  const [state, setState] = useState({ pending: false, error: null, result: null, meta: null });
  const active = useRef(null);
  useEffect(() => () => active.current?.abort(), []);
  const submit = async (path, body) => {
    if (active.current) return null;
    const controller = new AbortController();
    active.current = controller;
    setState({ pending: true, error: null, result: null, meta: null });
    try {
      const { data, meta } = await request(path, { method: 'POST', body, signal: controller.signal });
      if (!controller.signal.aborted) setState({ pending: false, error: null, result: data, meta: meta ?? null });
      return data;
    } catch (error) {
      if (!controller.signal.aborted) setState({ pending: false, error, result: null, meta: null });
      return null;
    } finally { if (active.current === controller) active.current = null; }
  };
  return { ...state, submit };
}

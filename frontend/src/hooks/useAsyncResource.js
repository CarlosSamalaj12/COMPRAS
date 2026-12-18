import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Estado explícito para recursos remotos: loading | success | error.
 * - reload(): muestra carga y reemplaza los datos.
 * - refresh(): actualización silenciosa para eventos en tiempo real; conserva los datos si falla.
 */
export function useAsyncResource(loader, deps = []) {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const mountedRef = useRef(true);
  const sequenceRef = useRef(0);
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async ({ silent = false } = {}) => {
    const sequence = ++sequenceRef.current;
    setState((previous) =>
      silent && previous.data
        ? { ...previous, error: null }
        : { status: 'loading', data: null, error: null }
    );

    try {
      const data = await loaderRef.current();
      if (mountedRef.current && sequence === sequenceRef.current) {
        setState({ status: 'success', data, error: null });
      }
      return data;
    } catch (error) {
      if (mountedRef.current && sequence === sequenceRef.current) {
        setState((previous) =>
          silent && previous.data
            ? { ...previous, error }
            : { status: 'error', data: null, error }
        );
      }
      return undefined;
    }
  }, []);

  useEffect(() => {
    load({ silent: false });
    return () => {
      sequenceRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(() => load({ silent: false }), [load]);
  const refresh = useCallback(() => load({ silent: true }), [load]);
  const setData = useCallback((updater) => {
    setState((previous) => {
      if (!previous.data) return previous;
      const nextData = typeof updater === 'function' ? updater(previous.data) : updater;
      return { ...previous, data: nextData };
    });
  }, []);

  return { ...state, reload, refresh, setData };
}

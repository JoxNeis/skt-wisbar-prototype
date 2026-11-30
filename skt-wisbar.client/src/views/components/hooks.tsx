import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useToast } from 'enterract';
import { AppError } from '@/managers/AppError';
import { MessageManager } from '@/managers/MessageManager';
import { useSession } from '@/views/app/SessionProvider';

/**
 * Loads data through a controller; reloads when `deps`, a reload() call or the signed-in user changes.
 * Keeps the previous data while a reload is in flight, so screens do not flash.
 */
export function useQuery<T>(load: () => Promise<T>, deps: readonly unknown[] = []) {
  const { epoch } = useSession();
  const [tick, setTick] = useState(0);
  const [state, setState] = useState<{ key: string | null; data: T | null; error: AppError | null }>({ key: null, data: null, error: null });
  const loadRef = useRef(load);
  useLayoutEffect(() => { loadRef.current = load; });
  const reload = useCallback(() => setTick(t => t + 1), []);
  const key = JSON.stringify([...deps, tick, epoch]);

  useEffect(() => {
    let alive = true;
    loadRef.current()
      .then(data => { if (alive) setState({ key, data, error: null }); })
      .catch(e => { if (alive) setState(s => ({ key, data: s.data, error: AppError.of(e) })); });
    return () => { alive = false; };
  }, [key]);

  return { data: state.data, error: state.error, loading: state.key !== key, reload };
}

/**
 * Runs one command (a write through a controller): a toast on success, the Indonesian message of the error code
 * on failure. Returns the result, or null when it failed.
 */
export function useCommand() {
  const toast = useToast();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, success?: string, options?: { onError?: (error: AppError) => void }): Promise<T | null> => {
    if (busy.current) return null;
    busy.current = true;
    setPending(true);
    try {
      const r = await fn();
      if (success) toast.show({ tone: 'success', title: success, duration: 3500 });
      return r;
    } catch (e) {
      const err = AppError.of(e);
      options?.onError?.(err);
      toast.show({ tone: err.code === 'Permission.Denied' ? 'warning' : 'error', title: MessageManager.text(err.code), message: <span className="code">{err.code}</span>, duration: 6000 });
      return null;
    } finally {
      busy.current = false;
      setPending(false);
    }
  }, [toast]);
  return { run, pending };
}

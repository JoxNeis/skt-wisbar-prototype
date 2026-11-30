import type { ReactNode } from 'react';
import { Alert, Spinner } from 'enterract';
import { MessageManager } from '@/managers/MessageManager';
import type { AppError } from '@/managers/AppError';
import s from './ui.module.css';

export function Loading({ label = 'Memuat…' }: { label?: string }) {
  return <div className={s.loading}><Spinner label={label} /></div>;
}

/** Shown when loading fails (e.g. a document id that does not exist) instead of spinning forever. */
export function LoadError({ error, action }: { error: AppError; action?: ReactNode }) {
  return (
    <div style={{ maxWidth: 640 }}>
      <Alert tone="error" title={MessageManager.text(error.code)} actions={action}><span className="code">{error.code}</span></Alert>
    </div>
  );
}

/** Renders the page body when the data is there, the error when it failed, a spinner while loading. */
export function Loaded<T>({ data, error, children }: { data: T | null; error: AppError | null; children: (data: T) => ReactNode }) {
  if (data !== null) return <>{children(data)}</>;
  if (error) return <LoadError error={error} />;
  return <Loading />;
}

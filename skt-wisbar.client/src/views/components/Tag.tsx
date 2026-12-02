import type { ReactNode } from 'react';
import { StatusBadge, type StatusTone } from 'enterract';
import { Icon, type IconName } from './Icon';
import { statusLook, type Hue } from './status';
import s from './ui.module.css';

const TONE: Record<Hue, StatusTone> = { success: 'success', warning: 'warning', danger: 'danger', info: 'info', neutral: 'neutral', signed: 'progress', teal: 'info' };

/**
 * A square status tag on enterract's StatusBadge: colour + icon + word, so colour is never the only cue.
 * `hue` picks one of the seven WISBAR status colours (signed = purple, teal = shipped/staging).
 */
export function Tag({ hue, icon, children, strike, title }: { hue: Hue; icon?: IconName; children: ReactNode; strike?: boolean; title?: string }) {
  return (
    <StatusBadge status={hue} tone={TONE[hue]} variant="outline" className={`wb-hue-${hue}`} title={title}
      label={<span className={s.tagLabel}>{icon && <Icon name={icon} size={14} />}<span className={strike ? s.strike : undefined}>{children}</span></span>} />
  );
}

/** Tag driven by the status map (status.ts). */
export function StatusTag({ kind, value, text, title }: { kind: string; value: string | boolean | null | undefined; text?: ReactNode; title?: string }) {
  const look = statusLook(kind, value);
  return <Tag hue={look.hue} icon={look.icon} strike={look.strike} title={title}>{text ?? look.label}</Tag>;
}

/** Document status; a deleted draft shows as deleted. */
export function DocStatus({ status, deleted }: { status: string; deleted?: boolean }) {
  return deleted ? <StatusTag kind="document" value="deleted" /> : <StatusTag kind="document" value={status} />;
}

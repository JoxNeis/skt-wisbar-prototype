// Formatting helpers. Times are stored in UTC (00_setup.sql sets time_zone = '+00:00'); the UI shows
// them in the location's local time zone (locations.time_zone: wib, wita or wit).
import type { TimeZoneCode } from '@/models/enums';

export const LOCALE = 'id-ID';

export const IANA_ZONE: Record<TimeZoneCode, string> = { wib: 'Asia/Jakarta', wita: 'Asia/Makassar', wit: 'Asia/Jayapura' };
export const ZONE_LABEL: Record<TimeZoneCode, string> = { wib: 'WIB', wita: 'WITA', wit: 'WIT' };

let activeZone: TimeZoneCode = 'wib';
/** The session location's time zone; set when the session location is known. */
export function setActiveTimeZone(zone: TimeZoneCode) { activeZone = zone; }
export function activeTimeZone(): string { return IANA_ZONE[activeZone]; }

const qtyFmt = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 3 });

export function fmtQty(value: number | null | undefined, unit?: string): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return unit ? `${qtyFmt.format(value)} ${unit}` : qtyFmt.format(value);
}

export function fmtSigned(value: number, unit?: string): string {
  const s = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${s}${fmtQty(Math.abs(value), unit)}`;
}

export function fmtPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${qtyFmt.format(value)}%`;
}

export function fmtDate(value: string | null | undefined): string {
  if (!value) return '—';
  const dateOnly = value.length === 10;
  const d = new Date(dateOnly ? `${value}T00:00:00Z` : value);
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', year: 'numeric', timeZone: dateOnly ? 'UTC' : activeTimeZone() }).format(d);
}

export function fmtDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: activeTimeZone() }).format(new Date(value));
}

export function fmtTime(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: activeTimeZone() }).format(new Date(value));
}

export function fmtLongToday(): string {
  return new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: activeTimeZone() }).format(new Date());
}

/** "2 jam", "45 mnt", "1 hr" */
export function fmtAge(fromIso: string, now = new Date()): string {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(fromIso).getTime()) / 60000));
  if (mins < 60) return `${mins} mnt`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} jam`;
  return `${Math.round(h / 24)} hari`;
}

/** Local calendar date in the location time zone, YYYY-MM-DD */
export function localDate(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: activeTimeZone() }).format(d);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / 86_400_000);
}

export function nowIso(): string {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Natural compare so "2" sorts before "10". */
export function naturalCompare(a: string | null | undefined, b: string | null | undefined): number {
  return (a ?? '').localeCompare(b ?? '', undefined, { numeric: true, sensitivity: 'base' });
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function sum<T>(rows: readonly T[], fn: (r: T) => number): number {
  return round3(rows.reduce((a, r) => a + fn(r), 0));
}

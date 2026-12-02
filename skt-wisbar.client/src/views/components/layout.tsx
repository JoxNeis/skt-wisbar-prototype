// Page and section layout on enterract: Panel (cards), Breadcrumb (page header), KpiCard, QuickFilter.
import type { CSSProperties, ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Breadcrumb, KpiCard, Panel, QuickFilter } from 'enterract';
import { Icon, type IconName } from './Icon';
import { cx } from '@/utils/format';
import s from './ui.module.css';

/** A titled panel. `note` is the grey text after the title; `flush` removes the body padding (tables, grids). */
export function Card({ title, note, actions, children, flush, footer, className, id }: {
  title?: ReactNode; note?: ReactNode; actions?: ReactNode; children?: ReactNode; flush?: boolean; footer?: ReactNode; className?: string; id?: string;
}) {
  const heading = title || note ? <>{title}{note && <span className={cx('meta', s.note)}>{note}</span>}</> : undefined;
  const hasBody = children !== undefined && children !== null && children !== false;
  return (
    <Panel title={heading} actions={actions} footer={footer || undefined} flush={flush} id={id} className={cx(!hasBody && s.headOnly, className)}>
      {hasBody ? children : null}
    </Panel>
  );
}

export interface Crumb { label: string; to?: string }

export function PageHeader({ title, subtitle, crumbs, actions, badges }: { title: ReactNode; subtitle?: ReactNode; crumbs?: Crumb[]; actions?: ReactNode; badges?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className={s.pageHead}>
      <div className="grow">
        {crumbs && (
          <Breadcrumb aria-label="Lokasi halaman" className={s.crumbs}
            items={crumbs.map((c, i) => ({ key: `${i}`, label: c.label, href: c.to ? `#${c.to}` : undefined, onNavigate: c.to ? () => navigate(c.to!) : undefined }))} />
        )}
        <div className="row-wrap" style={{ gap: 12 }}>
          <h1>{title}</h1>
          {badges}
        </div>
        {subtitle && <p className="meta" style={{ marginTop: 2 }}>{subtitle}</p>}
      </div>
      {actions && <div className="row-wrap">{actions}</div>}
    </div>
  );
}

export function EmptyState({ icon = 'inventory_2', title, children }: { icon?: IconName; title: string; children?: ReactNode }) {
  return (
    <div className={s.emptyState}>
      <Icon name={icon} size={32} />
      <strong style={{ color: 'var(--text)' }}>{title}</strong>
      {children}
    </div>
  );
}

/** One view of a list at a time (enterract QuickFilter in single mode, no "all" chip: "Semua" is one of the options). */
export function Segmented<K extends string>({ options, value, onChange, label = 'Tampilan' }: {
  options: Array<{ key: K; label: string; count?: number }>; value: K; onChange: (k: K) => void; label?: string;
}) {
  return (
    <QuickFilter aria-label={label} allLabel={false} options={options} value={[value]}
      onChange={keys => { const k = keys[0] as K | undefined; if (k && k !== value) onChange(k); }} />
  );
}

/** A dashboard counter. `note` is the small line under the figure; `highlight` is the navy "yours" tile. */
export function Kpi({ label, value, note, highlight, onClick }: { label: string; value: ReactNode; note?: ReactNode; highlight?: boolean; onClick?: () => void }) {
  return (
    <KpiCard label={label} onDrill={onClick} className={cx(highlight && 'wb-kpi-hi')}
      value={<>{value}{note && <span className={cx('meta', s.kpiNote)}>{note}</span>}</>} />
  );
}

/** Fields in two (or three) columns, for screens without a Form (filters, read-only details). */
export function FormGrid({ children, columns = 2 }: { children: ReactNode; columns?: 2 | 3 }) {
  return <div className={cx(s.formGrid, columns === 3 && s.formGrid3)}>{children}</div>;
}

/** A form grid cell spanning the whole row. */
export function Wide({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return <div style={{ gridColumn: '1 / -1', ...style }}>{children}</div>;
}

export function Filters({ children }: { children: ReactNode }) {
  return <div className={s.filters}>{children}</div>;
}

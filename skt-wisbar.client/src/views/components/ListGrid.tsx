import { useMemo, type ReactNode } from 'react';
import { DataGrid, toGridRows, type GridColumn } from 'enterract';
import { cx } from '@/utils/format';

export interface ListColumn<T> {
  /** A field of the row, or any unique id when `value` or `render` computes the cell. */
  key: string;
  header: string;
  width?: number;
  align?: 'start' | 'center' | 'end';
  frozen?: boolean;
  /** Value used for sorting and copying. Defaults to the field. */
  value?: (row: T) => unknown;
  render?: (row: T) => ReactNode;
  /** Show the value in the code font (document numbers, bin and batch codes). */
  code?: boolean;
  sortable?: boolean;
}

/** A read-only enterract DataGrid for list pages: sortable headers, copyable cells, Indonesian empty text. */
export function ListGrid<T extends object>({ rows, rowKey, columns, emptyText = 'Tidak ada data.', height = 'calc(100vh - 300px)', toolbar, label, selected, onSelect }: {
  rows: readonly T[]; rowKey: (row: T) => string | number; columns: ListColumn<T>[]; emptyText?: ReactNode; height?: number | string; toolbar?: ReactNode; label?: string;
  /** One row can be picked (enterract single row selection). */
  selected?: string | number | null; onSelect?: (key: string | null) => void;
}) {
  const gridRows = useMemo(() => toGridRows<T, undefined>(rows.map(r => ({ id: String(rowKey(r)), data: r, meta: undefined }))), [rows, rowKey]);
  const cols = useMemo<GridColumn<T, undefined>[]>(() => columns.map(c => ({
    field: c.key as GridColumn<T, undefined>['field'],
    id: c.key,
    header: c.header,
    label: c.header,
    width: c.width,
    align: c.align,
    frozen: c.frozen,
    sortable: c.sortable ?? true,
    value: c.value ? (row: { data: T }) => c.value!(row.data) : undefined,
    render: c.render ? (_v: unknown, row: { data: T }) => c.render!(row.data)
      : c.code ? (v: unknown) => <span className={cx('code')}>{v === null || v === undefined || v === '' ? '—' : String(v)}</span>
      : (v: unknown) => (v === null || v === undefined || v === '' ? <span className="muted">—</span> : String(v)),
  })), [columns]);
  return (
    <DataGrid<T, undefined> className="wb-table" rows={gridRows} columns={cols} editable={false} showStatusColumn={false} emptyText={emptyText} height={height} toolbar={toolbar} aria-label={label}
      selectionMode={onSelect ? 'single' : 'none'} selectedIds={onSelect ? (selected === null || selected === undefined ? [] : [String(selected)]) : undefined}
      onSelectionChange={onSelect ? ids => onSelect(ids[0] ?? null) : undefined} />
  );
}

/** A read-only table inside a panel: the same DataGrid as the lists, as tall as its rows. */
export function DataTable<T extends object>(props: Omit<Parameters<typeof ListGrid<T>>[0], 'height'>) {
  return <ListGrid<T> emptyText="Belum ada baris." {...props} height="auto" />;
}

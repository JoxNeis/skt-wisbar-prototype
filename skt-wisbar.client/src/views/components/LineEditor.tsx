import { useMemo, type ReactNode } from 'react';
import { DataGrid, type GridColumn, type GridRow, type GridRowsApi } from 'enterract';
import { Btn } from './Btn';
import { computedColumn, lineColumn } from './gridColumns';

/**
 * Editable document lines on an enterract DataGrid: type in cells, paste from Excel, add and remove rows.
 * The buttons are our own (Indonesian); `normalize` fixes dependent cells after an edit (e.g. the unit of a new item).
 * Drop-down columns are searchable: typing on the cell filters the options.
 */
export function LineEditor<T>({ api, columns, newRow, readOnly, emptyText = 'Belum ada baris.', height = 360, actions, toolbar, addLabel = 'Tambah baris', normalize, label, fixedRows }: {
  api: GridRowsApi<T, undefined>; columns: GridColumn<T, undefined>[]; newRow?: () => T; readOnly?: boolean; emptyText?: ReactNode; height?: number | string;
  actions?: (row: GridRow<T, undefined>) => ReactNode; toolbar?: ReactNode; addLabel?: string; normalize?: (row: GridRow<T, undefined>) => GridRow<T, undefined>; label?: string;
  /** Only the cell values can change: no add or delete. */
  fixedRows?: boolean;
}) {
  const visible = useMemo(() => api.rows.filter(r => r.status !== 'deleted'), [api.rows]);
  const cols = useMemo<GridColumn<T, undefined>[]>(() => {
    if (readOnly || !columns.length) return columns;
    if (fixedRows) return columns.map(lineColumn);
    return [...columns.map(lineColumn), computedColumn<T>({
      id: '__actions', header: '', label: 'Aksi', width: actions ? 104 : 56,
      render: (_v: unknown, row: GridRow<T, undefined>) => (
        <span className="row" style={{ gap: 2 }}>
          {actions?.(row)}
          <Btn size="sm" variant="ghost" icon="delete" title="Hapus baris" onClick={() => api.deleteRows([row.id])} />
        </span>
      ),
    })];
  }, [columns, readOnly, actions, api, fixedRows]);
  return (
    <DataGrid<T, undefined> rows={visible} columns={cols} editable={!readOnly} showStatusColumn={false} emptyText={emptyText} height={height} aria-label={label}
      onRowsChange={next => api.setRows([...(normalize ? next.map(normalize) : next), ...api.rows.filter(r => r.status === 'deleted')])}
      toolbar={(!readOnly && newRow) || toolbar ? <>{!readOnly && newRow && <Btn size="sm" icon="add" onClick={() => api.addRow(newRow(), undefined)}>{addLabel}</Btn>}{toolbar}</> : undefined} />
  );
}

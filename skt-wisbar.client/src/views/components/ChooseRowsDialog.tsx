import { useMemo, type ReactNode } from 'react';
import { Alert, Dialog, useGridRows, type GridColumn } from 'enterract';
import { Btn } from './Btn';
import { LineEditor } from './LineEditor';
import { computedColumn } from './gridColumns';
import { liveRows } from './gridRows';
import { fmtQty, round3 } from '@/utils/format';

export interface ChoiceOption { key: number; label: string; description?: string; /** most that can go to (or come from) this option */ max: number | null }
type Row = { key: number | null; amount: number | null };

/**
 * Pick several options (bins, stock records) with an amount each, on an editable enterract DataGrid:
 * the option cell is searchable, rows are added and removed in the grid, the checks are listed below it.
 */
export function ChooseRowsDialog({ title, intro, optionHeader, options, quantity, unit, prefill, busy, submitVerb, onClose, onSubmit, children }: {
  title: string; intro?: ReactNode; optionHeader: string; options: ChoiceOption[]; quantity: number; unit: string; prefill: Array<{ key: number; amount: number }>;
  busy?: boolean; submitVerb: string; onClose: () => void; onSubmit: (rows: Array<{ key: number; amount: number }>) => void; children?: ReactNode;
}) {
  const api = useGridRows<Row>((prefill.length ? prefill : [{ key: null as number | null, amount: quantity }]).map((r, i) => ({ id: `r${i}`, data: { key: r.key, amount: r.amount }, meta: undefined })));
  const byKey = useMemo(() => new Map(options.map(o => [o.key, o])), [options]);
  const columns = useMemo<GridColumn<Row, undefined>[]>(() => [
    { field: 'key', header: optionHeader, width: 340, editor: 'select', options: options.map(o => ({ key: o.key, label: o.label, description: o.description })) },
    { field: 'amount', header: `Jumlah (${unit})`, width: 140, editor: 'number', precision: 3, min: 0, align: 'end' },
    computedColumn<Row>({ id: 'max', header: 'Maksimal', width: 130, align: 'end', value: row => (row.data.key ? byKey.get(row.data.key)?.max ?? null : null), format: v => (v === null ? 'tanpa batas' : fmtQty(Number(v), unit)) }),
  ], [options, optionHeader, unit, byKey]);

  const rows = liveRows(api);
  const total = round3(rows.reduce((a, r) => a + (r.amount ?? 0), 0));
  const problems: string[] = [];
  rows.forEach((r, i) => {
    const n = i + 1;
    if (!r.key) problems.push(`Baris ${n}: pilih ${optionHeader.toLowerCase()}.`);
    else {
      const o = byKey.get(r.key);
      if (o?.max !== null && o?.max !== undefined && (r.amount ?? 0) > o.max + 1e-9) problems.push(`Baris ${n}: ${o.label} hanya ${fmtQty(o.max, unit)}.`);
      if (rows.filter(x => x.key === r.key).length > 1) problems.push(`Baris ${n}: ${o?.label ?? ''} dipilih dua kali.`);
    }
    if (!(r.amount && r.amount > 0)) problems.push(`Baris ${n}: jumlah harus lebih dari 0.`);
  });
  if (total > quantity + 1e-9) problems.push(`Total ${fmtQty(total, unit)} lebih dari ${fmtQty(quantity, unit)}.`);
  const unique = [...new Set(problems)];

  return (
    <Dialog open onClose={onClose} size="lg" title={title}
      footer={<>
        <span className="meta grow">Total {fmtQty(total, unit)} dari {fmtQty(quantity, unit)}</span>
        <Btn onClick={onClose}>Batal</Btn>
        <Btn variant="primary" icon="check" loading={busy} disabled={unique.length > 0 || !rows.length}
          onClick={() => onSubmit(rows.map(r => ({ key: r.key!, amount: r.amount! })))}>{submitVerb} {fmtQty(total, unit)}</Btn>
      </>}>
      <div className="stack">
        {intro && <p className="meta">{intro}</p>}
        {!options.length && <Alert tone="error" title="Tidak ada pilihan yang memenuhi syarat" />}
        <LineEditor<Row> api={api} columns={columns} height="auto" label={title} addLabel="Tambah baris"
          newRow={() => ({ key: null, amount: Math.max(0, round3(quantity - total)) })} />
        {unique.length > 0 && <Alert tone="warning" title="Periksa pilihan"><ul style={{ margin: 0, paddingLeft: 18 }}>{unique.map(p => <li key={p}>{p}</li>)}</ul></Alert>}
        {children}
      </div>
    </Dialog>
  );
}

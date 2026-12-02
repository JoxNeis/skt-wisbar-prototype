import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { Alert, Checkbox, DatePicker, Drawer, Form, TextArea, TextField, type FieldBinding } from 'enterract';
import { useAppForm } from '@/views/components/appForm';
import { Filters, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice, ConfirmDialog, Num, Pick, Search } from '@/views/components/fields';
import { ListGrid, type ListColumn } from '@/views/components/ListGrid';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { MASTER_RESOURCES, masterDataController, type MasterKey } from '@/controllers/master/MasterDataController';
import { catalogController } from '@/controllers/reference/CatalogController';
import { accountController } from '@/controllers/account/AccountController';
import { fmtDate, fmtQty } from '@/utils/format';
import { NotFoundPage } from '@/views/pages/shell/NotFoundPage';
import { MASTER_VIEW, type FieldDef, type Lookups } from './masterConfig';

type Row = Record<string, unknown> & { id: number };

export function MasterDataPage() {
  const { key } = useParams();
  if (!key || !(key in MASTER_VIEW)) return <NotFoundPage />;
  return <MasterTable key={key} resource={key as MasterKey} />;
}

function display(f: FieldDef | undefined, v: unknown, l: Lookups): string {
  if (v === null || v === undefined || v === '') return '—';
  if (!f) return String(v);
  switch (f.kind) {
    case 'ref': return f.ref?.(l).find(o => o.key === v)?.label ?? `#${String(v)}`;
    case 'enum': return f.values?.find(([k]) => k === v)?.[1] ?? String(v);
    case 'date': return fmtDate(String(v));
    case 'number': case 'int': return fmtQty(Number(v));
    case 'bool': return Number(v) ? 'Ya' : 'Tidak';
    default: return String(v);
  }
}

function MasterTable({ resource }: { resource: MasterKey }) {
  const view = MASTER_VIEW[resource];
  const { can } = useSession();
  const { run, pending } = useCommand();
  const canEdit = can(MASTER_RESOURCES[resource].permission);
  const { data, error, reload } = useQuery(async () => {
    const [rows, c, matrix] = await Promise.all([masterDataController.list(resource), catalogController.load(), resource === 'employee-permissions' ? accountController.matrix() : Promise.resolve(null)]);
    return { rows: rows as unknown as Row[], lookups: { c, permissions: matrix?.permissions ?? [] } as Lookups };
  }, [resource]);
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<{ id: number | null; values: Record<string, unknown> } | null>(null);
  const [removing, setRemoving] = useState<Row | null>(null);
  const fieldOf = (k: string) => view.fields.find(f => f.key === k);

  const rows = useMemo(() => {
    if (!data) return [];
    const t = q.trim().toLowerCase();
    return data.rows.filter(r => !t || view.columns.some(k => display(fieldOf(k), r[k], data.lookups).toLowerCase().includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, q, view]);

  const columns = useMemo<ListColumn<Row>[]>(() => {
    if (!data) return [];
    return [
      ...view.columns.map((k, i) => {
        const f = fieldOf(k);
        return {
          key: k, header: f?.label ?? k, width: i === 0 ? 180 : f?.kind === 'textarea' ? 280 : 160, frozen: i === 0, code: f?.kind === 'code',
          value: (r: Row) => (f?.kind === 'ref' || f?.kind === 'enum' ? display(f, r[k], data.lookups) : r[k]),
          render: f?.kind === 'bool' ? (r: Row) => <StatusTag kind="active" value={!!Number(r[k])} text={Number(r[k]) ? 'Ya' : 'Tidak'} />
            : f?.kind === 'enum' && k === 'status' ? (r: Row) => <StatusTag kind="user" value={String(r[k])} />
            : f?.kind === 'code' ? undefined : (r: Row) => display(f, r[k], data.lookups),
        } as ListColumn<Row>;
      }),
      ...(canEdit ? [{ key: '__act', header: '', width: 120, sortable: false, render: (r: Row) => (
        <span className="row" style={{ gap: 2 }}>
          <Btn size="sm" variant="ghost" icon="edit" title="Ubah" onClick={() => setEdit({ id: r.id, values: Object.fromEntries(view.fields.map(f => [f.key, r[f.key] ?? null])) })} />
          <Btn size="sm" variant="ghost" icon="delete" title="Hapus" onClick={() => setRemoving(r)} />
        </span>
      ) }] : []),
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, view, canEdit]);

  return (
    <>
      <PageHeader title={view.title} crumbs={[{ label: view.section }, { label: view.title }]} subtitle={view.subtitle}
        actions={canEdit && <Btn variant="primary" icon="add" onClick={() => setEdit({ id: null, values: { isActive: 1 } })}>Tambah {view.title.toLowerCase()}</Btn>} />
      {!canEdit && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Hanya baca untuk persona ini" /></div>}
      <Filters><div style={{ width: 300 }}><Search value={q} onChange={v => setQ(v ?? '')} /></div></Filters>
      <Loaded data={data} error={error}>{d => (
        <>
          <ListGrid<Row> rows={rows} rowKey={r => r.id} columns={columns} label={view.title} toolbar={<span className="meta">{rows.length} baris</span>} />
          {edit && <MasterForm key={edit.id ?? 'new'} resource={resource} id={edit.id} initial={edit.values} lookups={d.lookups} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
        </>
      )}</Loaded>
      <ConfirmDialog open={!!removing} title="Hapus data ini?" confirmLabel="Hapus" tone="danger" busy={pending} onClose={() => setRemoving(null)}
        onConfirm={async () => { const r = removing!; setRemoving(null); if (await run(() => masterDataController.remove(resource, r.id), 'Data dihapus') !== null) reload(); }}>
        {`Data dihapus dengan soft delete: tidak muncul lagi di pilihan, tetapi dokumen lama tetap menunjuk ke data ini.`}
      </ConfirmDialog>
    </>
  );
}

/** Add or change one row (enterract Form + useForm). Validation messages from the save land on their fields. */
function MasterForm({ resource, id, initial, lookups, onClose, onSaved }: {
  resource: MasterKey; id: number | null; initial: Record<string, unknown>; lookups: Lookups; onClose: () => void; onSaved: () => void;
}) {
  const view = MASTER_VIEW[resource];
  const fields = view.fields.filter(f => !(f.onlyNew && id));
  const { form, pending } = useAppForm<Record<string, unknown>, unknown>({
    initialValues: Object.fromEntries(fields.map(f => [f.key, initial[f.key] ?? (f.kind === 'bool' ? 1 : null)])),
    required: fields.filter(f => f.required).map(f => f.key),
    save: values => {
      const data = Object.fromEntries(fields.filter(f => f.kind !== 'password' && !f.readOnly).map(f => [f.key, values[f.key]]));
      return masterDataController.save(resource, id, data, typeof values.password === 'string' ? values.password : undefined);
    },
    success: id ? 'Perubahan disimpan' : 'Data ditambahkan',
    onSaved,
  });
  return (
    <Drawer open onClose={onClose} size="md" title={id ? `Ubah ${view.title.toLowerCase()}` : `Tambah ${view.title.toLowerCase()}`}
      footer={<><Btn onClick={onClose}>Batal</Btn><Btn type="submit" form={form.id} variant="primary" icon="save" loading={pending}>Simpan</Btn></>}>
      <Form form={form} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan" labels={Object.fromEntries(fields.map(f => [f.key, f.label]))}>
        {fields.map(f => <FieldInput key={f.key} f={f} binding={form.field(f.key)} lookups={lookups} />)}
      </Form>
    </Drawer>
  );
}

function FieldInput({ f, binding, lookups }: { f: FieldDef; binding: FieldBinding<unknown>; lookups: Lookups }) {
  const { value, onChange, ...rest } = binding;
  const common = { ...rest, label: f.label, helpText: f.help, readOnly: f.readOnly };
  switch (f.kind) {
    case 'textarea': return <TextArea {...common} value={(value as string) ?? ''} onChange={v => onChange(v || null)} autoGrow />;
    case 'number': return <Num {...common} value={value === null || value === undefined ? null : Number(value)} onChange={onChange} />;
    case 'int': return <Num {...common} precision={0} value={value === null || value === undefined ? null : Number(value)} onChange={onChange} />;
    case 'date': return <DatePicker {...common} value={value ? String(value).slice(0, 10) : null} onChange={v => onChange(v)} />;
    case 'bool': return <Checkbox {...common} value={!!Number(value)} onChange={v => onChange(v ? 1 : 0)} />;
    case 'enum': return <Choice<string> {...common} options={(f.values ?? []).map(([k, l]) => ({ key: k, label: l }))} value={(value as string) ?? null} onChange={onChange} />;
    case 'ref': return <Pick<number> {...common} options={f.ref?.(lookups) ?? []} value={(value as number) ?? null} onChange={onChange} />;
    case 'password': return <TextField {...common} type="password" value={(value as string) ?? ''} onChange={v => onChange(v)} autoComplete="new-password" />;
    default: return <TextField {...common} value={(value as string) ?? ''} onChange={v => onChange(v || null)} inputClassName={f.kind === 'code' ? 'code' : undefined} />;
  }
}

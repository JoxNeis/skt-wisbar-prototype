import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { Alert, DatePicker, Form, TextArea, TextField, updateRowData, useGridRows, useUnsavedChangesPrompt, type GridColumn, type GridRow } from 'enterract';
import { useAppForm } from '@/views/components/appForm';
import { Card, PageHeader, Wide } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Pick } from '@/views/components/fields';
import { options } from '@/views/components/options';
import { LineEditor } from '@/views/components/LineEditor';
import { computedColumn } from '@/views/components/gridColumns';
import { liveRows } from '@/views/components/gridRows';
import { ActionsBar, Attachments, LockBar, SignOffHistory, SignPanel, StepTracker } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { deliveryNoteController, type DeliveryNoteFull } from '@/controllers/inbound/DeliveryNoteController';
import { incomingController } from '@/controllers/inbound/IncomingController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import { fmtDate, fmtQty, localDate } from '@/utils/format';

type Head = {
  deliveryNumber: string | null; deliveryDate: string | null; fromOrganizationId: number | null; toOrganizationId: number | null;
  vehiclePlateNumber: string | null; estimatedArrivalDate: string | null; serviceName: string | null; remarks: string | null;
};

const HEAD_LABELS = {
  deliveryNumber: 'Nomor surat jalan', fromOrganizationId: 'Dari', toOrganizationId: 'Ke', estimatedArrivalDate: 'Perkiraan tiba',
  vehiclePlateNumber: 'Plat nomor kendaraan', serviceName: 'Jasa ekspedisi',
};

interface Line { itemId: number | null; batchId: number; amount: number | null; unitOfMeasurementId: number | null }

export function DeliveryNotePage() {
  const { id } = useParams();
  const isNew = id === 'new';
  const { data, error, reload } = useQuery(async () => ({
    catalog: await catalogController.load(),
    full: isNew ? null : await deliveryNoteController.get(id),
  }), [id]);
  return <Loaded data={data} error={error}>{d => <DeliveryNoteForm key={`${id}-${d.full?.meta.status}-${d.full?.lines.length}-${d.full?.note.updatedAt}`} c={d.catalog} full={d.full} reload={reload} />}</Loaded>;
}

function DeliveryNoteForm({ c, full, reload }: { c: Catalog; full: DeliveryNoteFull | null; reload: () => void }) {
  const { user, can } = useSession();
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const note = full?.note;
  const editable = can('delivery_note.manage') && (!note || (note.status === 'unsigned' && !note.isDeleted)) && full?.row.direction !== 'out';
  const api = useGridRows<Line>((full?.lines ?? []).map(l => ({ id: String(l.id), data: { itemId: l.itemId, batchId: l.batchId ?? 0, amount: l.amount, unitOfMeasurementId: l.unitOfMeasurementId }, meta: undefined })));

  const orgOptions = useMemo(() => options([...c.organizations.values()].filter(o => !o.isDeleted), o => o.id, o => `${o.code} · ${o.name}`), [c]);
  const itemOptions = useMemo(() => options([...c.items.values()].filter(i => !i.isDeleted), i => i.id, i => i.label), [c]);
  const columns = useMemo<GridColumn<Line, undefined>[]>(() => [
    { field: 'itemId', header: 'Item', width: 280, editor: 'select', options: itemOptions, required: true },
    { field: 'batchId', header: 'Batch (jika tertulis)', width: 200, editor: 'select',
      options: row => [{ key: 0, label: '— tanpa batch —' }, ...[...c.batches.values()].filter(b => b.itemId === row.data.itemId).map(b => ({ key: b.id, label: `${b.batchCode}${b.expiryDate ? ` · exp ${fmtDate(b.expiryDate)}` : ''}` }))] },
    { field: 'amount', header: 'Jumlah', width: 120, editor: 'number', precision: 3, min: 0, required: true, align: 'end' },
    { field: 'unitOfMeasurementId', header: 'Satuan', width: 110, editor: 'select', required: true, options: row => (row.data.itemId ? c.unitsOfItem(row.data.itemId).map(u => ({ key: u.id, label: u.code })) : []) },
    computedColumn<Line>({ id: 'base', header: 'Jumlah dasar', width: 130, align: 'end',
      value: row => (row.data.itemId && row.data.unitOfMeasurementId && row.data.amount ? c.toBase(row.data.itemId, row.data.unitOfMeasurementId, row.data.amount) : null),
      format: (v, row) => (v === null ? '—' : fmtQty(Number(v), c.baseUnitCode(row.data.itemId))) }),
  ], [c, itemOptions]);

  /** A new item gets its base unit; a batch of another item is cleared. */
  const normalize = (row: GridRow<Line, undefined>) => {
    const { itemId, unitOfMeasurementId, batchId } = row.data;
    if (!itemId) return row;
    const patch: Partial<Line> = {};
    if (!unitOfMeasurementId || !c.unitsOfItem(itemId).some(u => u.id === unitOfMeasurementId)) patch.unitOfMeasurementId = c.item(itemId)?.unitOfMeasurementId ?? null;
    if (batchId && c.batch(batchId)?.itemId !== itemId) patch.batchId = 0;
    return Object.keys(patch).length ? updateRowData(row, patch) : row;
  };

  // the header is an enterract form; the lines are the grid below, sent with it
  const { form } = useAppForm<Head, number>({
    initialValues: {
      deliveryNumber: note?.deliveryNumber ?? null, deliveryDate: note?.deliveryDate ?? null, fromOrganizationId: note?.fromOrganizationId ?? null,
      toOrganizationId: note?.toOrganizationId ?? user?.locationId ?? null, vehiclePlateNumber: note?.vehiclePlateNumber ?? null,
      estimatedArrivalDate: note?.estimatedArrivalDate?.slice(0, 10) ?? localDate(), serviceName: note?.serviceName ?? null, remarks: note?.remarks ?? null,
    },
    required: ['deliveryNumber', 'fromOrganizationId', 'toOrganizationId', 'estimatedArrivalDate', 'vehiclePlateNumber', 'serviceName'],
    save: head => deliveryNoteController.save(note?.id ?? null, {
      ...head, lines: liveRows(api).map(l => ({ itemId: l.itemId, batchId: l.batchId || null, amount: l.amount, unitOfMeasurementId: l.unitOfMeasurementId })),
    }),
    success: note ? 'Surat jalan disimpan' : 'Surat jalan dibuat',
    onSaved: savedId => { if (note) reload(); else navigate(href.deliveryNote(savedId), { replace: true }); },
  });
  useUnsavedChangesPrompt(editable && (form.isDirty || api.isDirty));
  const receive = async () => {
    const incId = await run(() => incomingController.start(note!.id), 'Penerimaan dimulai');
    if (incId !== null) navigate(href.incoming(incId));
  };

  const row = full?.row;
  const signed = note?.status === 'signed';
  return (
    <>
      <PageHeader title={note ? note.deliveryNumber : 'Surat jalan baru'} crumbs={[{ label: 'Inbound' }, { label: 'Surat jalan', to: href.deliveryNotes() }, { label: note ? note.documentNumber : 'Baru' }]}
        badges={row && <StatusTag kind="dn" value={row.state} />}
        subtitle={row ? `${note!.documentNumber} · ${row.fromName} → ${row.toName}` : 'Ketik dari kertas yang dibawa sopir, atau sebelum truk tiba. Atasan Anda menandatanganinya sebelum barang diterima.'}
        actions={row && <>
          {row.incomingId && <Btn icon="description" onClick={() => navigate(href.incoming(row.incomingId!))}>Buka {row.incomingNumber}</Btn>}
          {row.handoverId && <Btn icon="description" onClick={() => navigate(href.document(row.handoverId!))}>Buka handover</Btn>}
          {!row.incomingId && signed && row.direction === 'in' && can('incoming.manage') && <Btn variant="primary" icon="move_to_inbox" loading={pending} onClick={receive}>Terima kiriman ini</Btn>}
        </>} />
      {full && <StepTracker steps={[
        { label: 'Catat surat jalan', state: 'done' },
        { label: 'Tanda tangan', state: signed ? 'signed' : 'current' },
        { label: row?.direction === 'out' ? 'Dikirim' : 'Diterima (incoming)', state: !signed ? 'todo' : row?.state === 'received' || row?.state === 'shipped' ? 'done' : 'current' },
      ]} />}
      {signed && <LockBar signed={full!.meta.signed} reversed={note?.status === 'reversed'} />}
      {row?.direction === 'out' && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Surat jalan keluar dibuat dari handover outbound">Isi mengikuti hasil picking; ubah lewat handover-nya.</Alert></div>}

      <div className="stack">
        <Card title="Pengiriman">
          <Form form={form} columns={2} readOnly={!editable} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan" labels={HEAD_LABELS}>
            <TextField label="Nomor surat jalan" helpText="Nomor dari pengirim; unik per pengirim" inputClassName="code" {...form.field('deliveryNumber')} />
            <DatePicker label="Tanggal surat jalan" {...form.field('deliveryDate')} />
            <Pick<number> label="Dari" options={orgOptions} {...form.field('fromOrganizationId')} />
            <Pick<number> label="Ke" options={options(c.locations, l => l.id, l => `${l.code} · ${l.name}`)} {...form.field('toOrganizationId')} />
            <DatePicker label="Perkiraan tiba" {...form.field('estimatedArrivalDate')} />
            <TextField label="Plat nomor kendaraan" placeholder="L 1234 AB" inputClassName="code" {...form.field('vehiclePlateNumber')}
              onChange={v => form.setValue('vehiclePlateNumber', v ? v.toUpperCase() : null)} />
            <TextField label="Jasa ekspedisi" placeholder="Nama ekspedisi" {...form.field('serviceName')} />
            <Wide><TextArea label="Catatan" autoGrow {...form.field('remarks')} /></Wide>
          </Form>
        </Card>
        <Card title="Baris surat jalan" note="Satu baris per item (dan batch bila tertulis). Bisa tempel dari Excel." flush>
          <LineEditor<Line> api={api} columns={columns} readOnly={!editable} normalize={normalize} label="Baris surat jalan"
            newRow={() => ({ itemId: null, batchId: 0, amount: null, unitOfMeasurementId: null })} emptyText="Belum ada baris. Klik Tambah baris." />
        </Card>
        {full && <SignPanel meta={full.meta} onDone={reload} onDeleted={() => navigate(href.deliveryNotes())} what="surat jalan" />}
        {full && <SignOffHistory signOffs={full.meta.signOffs} />}
        {full && <Attachments meta={full.meta} onDone={reload} />}
        {row?.incomingId && <span className="meta">Diterima di <AppLink to={href.incoming(row.incomingId)}>{row.incomingNumber}</AppLink>.</span>}
      </div>

      {editable && (
        <ActionsBar>
          <span className="meta grow">{liveRows(api).length} baris</span>
          <Btn onClick={() => navigate(href.deliveryNotes())}>Batal</Btn>
          <Btn type="submit" form={form.id} variant="primary" icon="save" loading={form.isSubmitting}>{note ? 'Simpan perubahan' : 'Simpan surat jalan'}</Btn>
        </ActionsBar>
      )}
    </>
  );
}

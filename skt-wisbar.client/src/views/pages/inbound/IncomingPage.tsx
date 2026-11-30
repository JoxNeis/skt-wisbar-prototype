import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert, Badge, DatePicker, Dialog, Form, Tabs, TextArea, TextField, useGridRows, type GridColumn, type GridRow } from 'enterract';
import { useAppForm } from '@/views/components/appForm';
import { DataTable } from '@/views/components/ListGrid';
import type { DeliveryNoteLineView } from '@/controllers/inbound/DeliveryNoteController';
import { Card, EmptyState, PageHeader, Wide } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag, Tag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice, Num, Pick } from '@/views/components/fields';
import { options } from '@/views/components/options';
import { LineEditor } from '@/views/components/LineEditor';
import { liveRows } from '@/views/components/gridRows';
import { ScanField, ScanStep } from '@/views/components/flow';
import { Attachments, HeadGrid, LockBar, QuantityStrip, SignOffHistory, SignPanel, StepTracker, type TrackStep } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { incomingController, type CountProgress, type IncomingFull, type ScanPreview, type WeighingView } from '@/controllers/inbound/IncomingController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import type { Acceptance } from '@/models/enums';
import { fmtDate, fmtQty, fmtSigned, round3 } from '@/utils/format';
import dp from '@/views/components/documents.module.css';

type TabKey = 'note' | 'arrival' | 'count' | 'weigh' | 'sign';

export function IncomingPage() {
  const { id } = useParams();
  const { data, error, reload } = useQuery(async () => ({ full: await incomingController.get(id), c: await catalogController.load() }), [id]);
  return <Loaded data={data} error={error}>{d => <IncomingDocument full={d.full} c={d.c} reload={reload} />}</Loaded>;
}

function IncomingDocument({ full, c, reload }: { full: IncomingFull; c: Catalog; reload: () => void }) {
  const navigate = useNavigate();
  const inc = full.incoming;
  const signed = inc.status !== 'unsigned';
  const [tab, setTab] = useState<TabKey>(signed ? 'sign' : full.lines.length ? 'count' : 'arrival');
  const missingWeigh = full.lines.filter(l => l.acceptance === 'accepted' && l.needWeighing && !l.weighed);
  const plotOpen = full.plotting.open > 0;
  const paOpen = full.plotting.planned > 0;

  const steps: TrackStep[] = [
    { label: 'Surat jalan', state: 'done' },
    { label: 'Kedatangan dan hitung', state: signed ? 'done' : 'current' },
    { label: 'Tanda tangan incoming', state: signed ? 'signed' : 'todo' },
    { label: 'Plotting', state: !signed ? 'todo' : plotOpen ? 'current' : 'done' },
    { label: 'Put away', state: !signed || (plotOpen && !paOpen && !full.plotting.putAway) ? 'todo' : paOpen ? 'current' : full.plotting.putAway ? 'done' : 'todo' },
  ];
  const blockers = [
    ...(full.lines.length ? [] : ['Belum ada baris yang dihitung.']),
    ...(missingWeigh.length ? [`Belum ditimbang: ${missingWeigh.map(l => l.batchCode).join(', ')}`] : []),
    ...full.lines.filter(l => l.acceptance === 'rejected' && !l.rejectReason).map(l => `Batch ${l.batchCode} ditolak tanpa alasan.`),
  ];

  const tabs = [
    { key: 'note', label: 'Surat jalan', content: <NoteTab full={full} /> },
    { key: 'arrival', label: 'Kedatangan', content: <ArrivalTab full={full} c={c} reload={reload} /> },
    { key: 'count', label: 'Scan dan hitung', badge: <Badge tone="neutral" count={full.lines.length} />, content: <CountTab full={full} c={c} reload={reload} /> },
    ...(full.needsWeighing ? [{ key: 'weigh', label: 'Timbang', badge: <Badge tone="warning" count={missingWeigh.length} />, content: <WeighTab full={full} reload={reload} /> }] : []),
    { key: 'sign', label: 'Tinjau dan tanda tangan', content: (
      <div className="stack">
        {progressByUnit(full).map(st => <QuantityStrip key={st.unit} expected={st.expected} accepted={st.accepted} rejected={st.rejected} unit={st.unit} />)}
        <SignPanel meta={full.meta} blockers={blockers} onDone={reload} onDeleted={() => navigate(href.incomings())} what="incoming" />
        <SignOffHistory signOffs={full.meta.signOffs} />
        <Attachments meta={full.meta} onDone={reload} />
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title={inc.documentNumber} crumbs={[{ label: 'Inbound' }, { label: 'Incoming', to: href.incomings() }, { label: inc.documentNumber }]}
        badges={<DocStatus status={inc.status} deleted={inc.isDeleted} />}
        subtitle={`${full.note.deliveryNumber} · ${full.fromName} → ${full.toName} · dimulai oleh ${full.meta.createdByName}`}
        actions={<>
          <Btn icon="description" onClick={() => navigate(href.deliveryNote(full.note.id))}>Buka surat jalan</Btn>
          {signed && plotOpen && <Btn variant="primary" icon="grid_view" onClick={() => navigate(href.plotting('incoming', inc.id))}>Plotting</Btn>}
          {signed && !plotOpen && paOpen && <Btn variant="primary" icon="move_to_inbox" onClick={() => navigate(href.putAway('incoming', inc.id))}>Put away</Btn>}
        </>} />
      <StepTracker steps={steps} />
      {signed && <LockBar signed={full.meta.signed} reversed={inc.status === 'reversed'}
        extra={full.plotting.unitCode && <span>Belum di-plot {fmtQty(full.plotting.open, full.plotting.unitCode)} · direncanakan {fmtQty(full.plotting.planned, full.plotting.unitCode)} · sudah put away {fmtQty(full.plotting.putAway, full.plotting.unitCode)}</span>} />}
      {!signed && !full.canEdit && !inc.isDeleted && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Hanya baca untuk persona ini">Warehouse Admin dan Warehouse Staff mencatat hitungan; atasan pembuat menandatangani.</Alert></div>}
      <Tabs items={tabs} value={tab} onChange={k => setTab(k as TabKey)} aria-label="Bagian incoming" />
    </>
  );
}

function progressByUnit(full: IncomingFull) {
  const byUnit = new Map<string, { unit: string; expected: number; accepted: number; rejected: number }>();
  for (const p of full.progress) {
    const r = byUnit.get(p.unitCode) ?? { unit: p.unitCode, expected: 0, accepted: 0, rejected: 0 };
    r.expected = round3(r.expected + (p.onNote ?? 0));
    r.accepted = round3(r.accepted + p.accepted);
    r.rejected = round3(r.rejected + p.rejected);
    byUnit.set(p.unitCode, r);
  }
  return [...byUnit.values()];
}

// ---------------------------------------------------------------- delivery note (read-only reference)

function NoteTab({ full }: { full: IncomingFull }) {
  const n = full.note;
  return (
    <Card title={n.deliveryNumber} note="Yang menurut pengirim ada di truk (hanya baca)" flush>
      <div style={{ padding: 16 }}>
        <HeadGrid items={[
          { label: 'Perkiraan tiba', value: fmtDate(n.estimatedArrivalDate) }, { label: 'Tanggal surat jalan', value: fmtDate(n.deliveryDate) },
          { label: 'Kendaraan', value: <span className="code">{n.vehiclePlateNumber}</span> }, { label: 'Ekspedisi', value: n.serviceName },
        ]} />
      </div>
      <DataTable<DeliveryNoteLineView> rows={full.noteLines} rowKey={l => l.id} label="Baris surat jalan"
        columns={[
          { key: 'itemCode', header: 'Item', width: 280, value: l => `${l.itemCode} ${l.itemName}` },
          { key: 'batchCode', header: 'Batch', width: 140, code: true },
          { key: 'expiryDate', header: 'Kedaluwarsa', width: 130, value: l => fmtDate(l.expiryDate) },
          { key: 'amount', header: 'Jumlah', width: 130, align: 'end', value: l => fmtQty(l.amount, l.unitCode) },
          { key: 'baseAmount', header: 'Jumlah dasar', width: 140, align: 'end', value: l => fmtQty(l.baseAmount, l.baseUnitCode) },
        ]} />
    </Card>
  );
}

// ---------------------------------------------------------------- arrival

type ArrivalForm = {
  fromOrganizationId: number | null; toOrganizationId: number | null; vehiclePlateNumber: string; driverName: string | null;
  actualArrivalDate: string; serviceName: string; remarks: string | null;
};

function ArrivalTab({ full, c, reload }: { full: IncomingFull; c: Catalog; reload: () => void }) {
  const inc = full.incoming;
  const ro = !full.canEdit;
  const { form, pending } = useAppForm<ArrivalForm, void>({
    initialValues: {
      fromOrganizationId: inc.fromOrganizationId, toOrganizationId: inc.toOrganizationId, vehiclePlateNumber: inc.vehiclePlateNumber,
      driverName: inc.driverName, actualArrivalDate: inc.actualArrivalDate.slice(0, 10), serviceName: inc.serviceName, remarks: inc.remarks,
    },
    required: ['fromOrganizationId', 'toOrganizationId', 'vehiclePlateNumber', 'actualArrivalDate', 'serviceName'],
    save: values => incomingController.updateArrival(inc.id, values),
    success: 'Kedatangan disimpan',
    onSaved: reload,
  });
  const differs = (value: unknown, onNote: unknown) => (String(value ?? '') !== String(onNote ?? '') ? 'Berbeda dengan surat jalan' : undefined);
  const orgs = options([...c.organizations.values()], o => o.id, o => `${o.code} · ${o.name}`);
  return (
    <Card title="Kedatangan" note="Terisi dari surat jalan. Ubah yang berbeda di truk."
      footer={!ro && <div className="row" style={{ justifyContent: 'flex-end', width: '100%' }}>
        {form.isDirty && <span className="meta grow">Ada perubahan yang belum disimpan</span>}
        <Btn type="submit" form={form.id} variant="primary" icon="save" loading={pending} disabled={!form.isDirty}>Simpan kedatangan</Btn>
      </div>}>
      <Form form={form} columns={2} readOnly={ro} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan"
        labels={{ fromOrganizationId: 'Pengirim sebenarnya', toOrganizationId: 'Penerima', vehiclePlateNumber: 'Plat nomor', actualArrivalDate: 'Tanggal tiba', serviceName: 'Jasa ekspedisi' }}>
        <Pick<number> label="Pengirim sebenarnya" options={orgs} {...form.field('fromOrganizationId')} warning={differs(form.values.fromOrganizationId, full.note.fromOrganizationId)} />
        <Pick<number> label="Penerima" options={orgs} {...form.field('toOrganizationId')} />
        <DatePicker label="Tanggal tiba" helpText="Cek brand memakai tanggal ini" {...form.field('actualArrivalDate')} />
        <TextField label="Plat nomor kendaraan" inputClassName="code" {...form.field('vehiclePlateNumber')}
          onChange={v => form.setValue('vehiclePlateNumber', (v ?? '').toUpperCase())} warning={differs(form.values.vehiclePlateNumber, full.note.vehiclePlateNumber)} />
        <TextField label="Nama sopir" {...form.field('driverName')} />
        <TextField label="Jasa ekspedisi" {...form.field('serviceName')} warning={differs(form.values.serviceName, full.note.serviceName)} />
        <Wide><TextArea label="Catatan" autoGrow {...form.field('remarks')} /></Wide>
      </Form>
    </Card>
  );
}

// ---------------------------------------------------------------- scan and count

function CountTab({ full, c, reload }: { full: IncomingFull; c: Catalog; reload: () => void }) {
  return (
    <div className="stack">
      <div className={dp.countLayout}>
        {full.canEdit && <ScanCount full={full} c={c} onAdded={reload} />}
        <Card title="Surat jalan vs hasil hitung" note="Surat jalan jadi acuan; hitungan dari hasil scan" flush>
          {full.progress.length ? (
            <DataTable<CountProgress> rows={full.progress} rowKey={p => p.key} label="Surat jalan vs hasil hitung"
              columns={[
                { key: 'itemCode', header: 'Item', width: 240, value: p => `${p.itemCode} ${p.itemName}` },
                { key: 'batchCode', header: 'Batch', width: 120, code: true },
                { key: 'onNote', header: 'Surat jalan', width: 120, align: 'end', render: p => (p.onNote === null ? <Tag hue="danger">Tidak ada</Tag> : fmtQty(p.onNote, p.unitCode)) },
                { key: 'accepted', header: 'Diterima', width: 120, align: 'end', render: p => <strong>{fmtQty(p.accepted, p.unitCode)}</strong> },
                { key: 'rejected', header: 'Ditolak', width: 110, align: 'end', render: p => (p.rejected ? <span className="danger-text">{fmtQty(p.rejected, p.unitCode)}</span> : '—') },
                { key: 'check', header: 'Cek', width: 170, sortable: false, render: p => {
                  const diff = round3(p.accepted + p.rejected - (p.onNote ?? 0));
                  if (p.onNote === null) return <StatusTag kind="acceptance" value="rejected" text="Tidak di surat jalan" />;
                  return diff === 0 ? <StatusTag kind="quantity" value="equal" /> : <StatusTag kind="quantity" value={diff < 0 ? 'short' : 'over'} text={`${diff < 0 ? 'Kurang' : 'Lebih'} ${fmtQty(Math.abs(diff), p.unitCode)}`} />;
                } },
              ]} />
          ) : <EmptyState icon="qr_code_scanner" title="Belum ada yang dihitung">Scan label item pertama saat truk dibongkar.</EmptyState>}
        </Card>
      </div>
      <CountedLines key={full.lines.map(l => `${l.id}:${l.amount}:${l.acceptance}:${l.unitOfMeasurementId}:${l.rejectReason}`).join('|')} full={full} c={c} reload={reload} />
    </div>
  );
}

/** Two fixed steps per box: 1. scan the item label, 2. type the amount. */
function ScanCount({ full, c, onAdded }: { full: IncomingFull; c: Catalog; onAdded: () => void }) {
  const { run, pending } = useCommand();
  const [preview, setPreview] = useState<ScanPreview | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [unitId, setUnitId] = useState<number | null>(null);
  const scan = async (code: string) => {
    const p = await run(() => incomingController.previewScan(full.incoming.id, code));
    if (p) { setPreview(p); setAmount(p.amount); setUnitId(p.unitOfMeasurementId); }
  };
  const add = async () => {
    if (!preview) return;
    const r = await run(() => incomingController.addScan(full.incoming.id, preview.label, amount, unitId), `${preview.batchCode}: ${fmtQty(amount, c.unitCode(unitId))} ditambahkan`);
    if (r) { setPreview(null); setAmount(null); onAdded(); }
  };
  return (
    <Card title="Scan dan hitung" note="Satu scan per box">
      <div className="stack">
        <div className="stack-sm" style={{ gap: 0 }}>
          <ScanStep n={1} state={preview ? 'done' : 'now'} label={preview ? 'Label item' : 'Scan label item'} value={preview ? `${preview.itemCode} · ${preview.batchCode}` : undefined} />
          <ScanStep n={2} state={preview ? 'now' : 'todo'} label="Isi jumlah box ini" />
        </div>
        {!preview && <ScanField autoFocus placeholder="Scan label item" onScan={scan} demo={full.demoLabels.slice(0, 6).map(d => ({ label: d.text, code: d.label }))} />}
        {preview && (
          <>
            <div className={dp.scanned}>
              <div className="grow">
                <div className="strong"><span className="code">{preview.itemCode}</span> {preview.itemName}</div>
                <div className="meta">Batch <span className="code">{preview.batchCode}</span>{preview.boxNumber ? ` · box ${preview.boxNumber}` : ''} · {preview.batchExists ? 'batch sudah ada' : 'batch baru'}</div>
                {preview.noteBase !== null && <div className="meta">Surat jalan {fmtQty(preview.noteBase, preview.baseUnitCode)} · sudah dihitung {fmtQty(preview.countedBase, preview.baseUnitCode)}</div>}
              </div>
              <StatusTag kind="acceptance" value={preview.onNote ? 'accepted' : 'rejected'} text={preview.onNote ? 'Di surat jalan' : 'Tidak di surat jalan'} />
            </div>
            {preview.warnings.map(w => <Alert key={w} tone="warning" title={w} />)}
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="grow"><Num label="Langkah 2: jumlah" required autoFocus value={amount} min={0} onChange={setAmount} onKeyDown={e => { if (e.key === 'Enter') add(); }} /></div>
              <div style={{ width: 120 }}><Choice<number> label="Satuan" options={c.unitsOfItem(preview.itemId).map(u => ({ key: u.id, label: u.code }))} value={unitId} onChange={setUnitId} /></div>
            </div>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <Btn variant="ghost" icon="restart_alt" onClick={() => setPreview(null)}>Scan ulang</Btn>
              <Btn variant="primary" icon="add" loading={pending} disabled={!(amount && amount > 0) || !unitId} onClick={add}>Tambahkan</Btn>
            </div>
          </>
        )}
      </div>
    </Card>
  );
}

interface CountRow {
  lineId: number; itemId: number; item: string; batchId: number; batchCode: string; expiryDate: string | null; amount: number | null; unitOfMeasurementId: number | null;
  acceptance: Acceptance; rejectReason: string | null; remarks: string | null; deliveryNoteDetailId: number | null; brand: string; brandOk: boolean;
}

/** The counted lines as a grid: correct an amount, reject part of a batch with a reason, add remarks. */
function CountedLines({ full, c, reload }: { full: IncomingFull; c: Catalog; reload: () => void }) {
  const { run, pending } = useCommand();
  const api = useGridRows<CountRow>(full.lines.map(l => ({ id: String(l.id), meta: undefined, data: {
    lineId: l.id, itemId: l.itemId, item: `${l.itemCode} · ${l.itemName}`, batchId: l.batchId, batchCode: l.batchCode, expiryDate: l.expiryDate, amount: l.amount,
    unitOfMeasurementId: l.unitOfMeasurementId, acceptance: l.acceptance, rejectReason: l.rejectReason, remarks: l.remarks, deliveryNoteDetailId: l.deliveryNoteDetailId, brand: l.brandName, brandOk: l.brandOk,
  } })));
  const columns = useMemo<GridColumn<CountRow, undefined>[]>(() => [
    { field: 'item', header: 'Item', width: 240 },
    { field: 'batchCode', header: 'Batch', width: 130, render: v => <span className="code">{String(v)}</span> },
    { field: 'expiryDate', header: 'Kedaluwarsa', width: 120, format: v => fmtDate(v as string | null) },
    { field: 'amount', header: 'Jumlah', width: 110, editor: 'number', precision: 3, min: 0, required: true, align: 'end' },
    { field: 'unitOfMeasurementId', header: 'Satuan', width: 100, editor: 'select', required: true, options: row => c.unitsOfItem(row.data.itemId).map(u => ({ key: u.id, label: u.code })) },
    { field: 'acceptance', header: 'Kondisi', width: 120, editor: 'select', required: true, options: [{ key: 'accepted', label: 'Diterima' }, { key: 'rejected', label: 'Ditolak' }] },
    { field: 'rejectReason', header: 'Alasan tolak', width: 220, editor: 'text', readOnly: row => row.data.acceptance === 'accepted' },
    { field: 'remarks', header: 'Catatan', width: 180, editor: 'text' },
    { field: 'brand', header: 'Cek brand', width: 170, render: (_v, row) => <StatusTag kind="acceptance" value={row.data.brandOk ? 'accepted' : 'rejected'} text={row.data.brand} title={row.data.brandOk ? 'Brand ditangani lokasi ini' : 'Brand tidak ditangani lokasi ini'} /> },
  ], [c]);
  const split = (row: GridRow<CountRow, undefined>) => api.addRow({ ...row.data, lineId: 0, amount: 0, acceptance: 'rejected', rejectReason: null, remarks: null }, undefined);
  const save = async () => {
    const rows = liveRows(api);
    if (await run(() => incomingController.saveLines(full.incoming.id, rows.map(r => ({
      id: r.lineId || null, batchId: r.batchId, amount: r.amount, unitOfMeasurementId: r.unitOfMeasurementId, acceptance: r.acceptance,
      rejectReason: r.rejectReason, remarks: r.remarks, deliveryNoteDetailId: r.deliveryNoteDetailId,
    }))), 'Baris disimpan') !== null) reload();
  };
  if (!full.lines.length) return null;
  return (
    <Card title="Baris yang dihitung" note={full.canEdit ? 'Koreksi jumlah, tolak sebagian batch dengan alasan, atau hapus baris yang salah scan' : undefined} flush
      footer={full.canEdit && <div className="row" style={{ justifyContent: 'flex-end', width: '100%' }}>
        {api.isDirty && <span className="meta grow">Ada perubahan yang belum disimpan</span>}
        <Btn onClick={() => api.rejectChanges()} disabled={!api.isDirty}>Batalkan perubahan</Btn>
        <Btn variant="primary" icon="save" loading={pending} disabled={!api.isDirty || api.hasErrors} onClick={save}>Simpan baris</Btn>
      </div>}>
      {full.lines.some(l => !l.brandOk) && <div style={{ padding: 12 }}><Alert tone="error" title="Brand tidak ditangani lokasi ini">Baris yang gagal cek brand otomatis ditolak dan masuk bin karantina saat put away.</Alert></div>}
      <LineEditor<CountRow> api={api} columns={columns} readOnly={!full.canEdit} height={320} label="Baris yang dihitung"
        actions={row => <Btn size="sm" variant="ghost" icon="call_split" title="Pecah baris (sebagian ditolak)" onClick={() => split(row)} />} />
    </Card>
  );
}

// ---------------------------------------------------------------- weighing

type WeighForm = {
  incomingDetailId: number | null; boxCount: number | null; writtenNetWeight: number | null; writtenGrossWeight: number | null;
  actualPackagingWeight: number | null; actualGrossWeight: number | null; moistureContent: number | null; remarks: string | null;
};

function WeighTab({ full, reload }: { full: IncomingFull; reload: () => void }) {
  const { run } = useCommand();
  const [edit, setEdit] = useState<{ id: number | null; values: WeighForm } | null>(null);
  const toWeigh = full.lines.filter(l => l.needWeighing && l.acceptance === 'accepted');
  const blank = (lineId: number | null): WeighForm => ({ incomingDetailId: lineId, boxCount: null, writtenNetWeight: null, writtenGrossWeight: null, actualPackagingWeight: null, actualGrossWeight: null, moistureContent: null, remarks: null });
  const fromView = (w: WeighingView): WeighForm => ({
    incomingDetailId: w.incomingDetailId, boxCount: w.boxCount, writtenNetWeight: w.writtenNetWeight, writtenGrossWeight: w.writtenGrossWeight,
    actualPackagingWeight: w.actualPackagingWeight, actualGrossWeight: w.actualGrossWeight, moistureContent: w.moistureContent, remarks: w.remarks,
  });
  return (
    <div className="stack">
      <Alert tone="info" title="Item yang perlu ditimbang">Satu penimbangan per baris. Netto = bruto ditimbang − kemasan; selisih dibandingkan dengan netto di label.</Alert>
      <Card title="Penimbangan" flush actions={full.canEdit && <Btn size="sm" icon="add" onClick={() => setEdit({ id: null, values: blank(toWeigh.find(l => !l.weighed)?.id ?? null) })}>Tambah penimbangan</Btn>}>
        <DataTable<WeighingView> rows={full.weighings} rowKey={w => w.id} label="Penimbangan" emptyText="Belum ada penimbangan."
          columns={[
            { key: 'batchCode', header: 'Batch', width: 170, render: w => <><span className="code">{w.batchCode}</span> <span className="meta">{w.itemName}</span></> },
            { key: 'boxCount', header: 'Box', width: 70, align: 'end' },
            { key: 'writtenNetWeight', header: 'Netto label', width: 110, align: 'end', value: w => fmtQty(w.writtenNetWeight) },
            { key: 'writtenGrossWeight', header: 'Bruto label', width: 110, align: 'end', value: w => fmtQty(w.writtenGrossWeight) },
            { key: 'actualPackagingWeight', header: 'Kemasan', width: 100, align: 'end', value: w => fmtQty(w.actualPackagingWeight) },
            { key: 'actualGrossWeight', header: 'Bruto timbang', width: 120, align: 'end', value: w => fmtQty(w.actualGrossWeight) },
            { key: 'measuredNetWeight', header: 'Netto timbang', width: 120, align: 'end', render: w => <strong>{fmtQty(w.measuredNetWeight, 'kg')}</strong> },
            { key: 'netWeightVariance', header: 'Selisih', width: 100, align: 'end', render: w => <span className={w.netWeightVariance < 0 ? 'danger-text' : undefined}>{fmtSigned(w.netWeightVariance, 'kg')}</span> },
            { key: 'moistureContent', header: 'Kadar air', width: 100, align: 'end', value: w => (w.moistureContent === null ? null : `${fmtQty(w.moistureContent)}%`) },
            { key: 'weighedByName', header: 'Oleh', width: 140 },
            ...(full.canEdit ? [{ key: 'act', header: '', width: 96, sortable: false, render: (w: WeighingView) => (
              <span className="row" style={{ gap: 2 }}>
                <Btn size="sm" variant="ghost" icon="edit" title="Ubah" onClick={() => setEdit({ id: w.id, values: fromView(w) })} />
                <Btn size="sm" variant="ghost" icon="delete" title="Hapus" onClick={async () => { if (await run(() => incomingController.removeWeighing(full.incoming.id, w.id), 'Penimbangan dihapus') !== null) reload(); }} />
              </span>
            ) }] : []),
          ]} />
      </Card>
      {toWeigh.some(l => !l.weighed) && <Alert tone="warning" title={`Belum ditimbang: ${toWeigh.filter(l => !l.weighed).map(l => l.batchCode).join(', ')}`}>Incoming tidak bisa ditandatangani sebelum semua baris ini ditimbang.</Alert>}
      {edit && <WeighDialog key={edit.id ?? 'new'} incomingId={full.incoming.id} weighingId={edit.id} initial={edit.values} lines={toWeigh} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function WeighDialog({ incomingId, weighingId, initial, lines, onClose, onSaved }: {
  incomingId: number; weighingId: number | null; initial: WeighForm; lines: IncomingFull['lines']; onClose: () => void; onSaved: () => void;
}) {
  const { form, pending } = useAppForm<WeighForm, void>({
    initialValues: initial,
    required: ['incomingDetailId', 'boxCount', 'writtenNetWeight', 'writtenGrossWeight', 'actualPackagingWeight', 'actualGrossWeight'],
    save: values => incomingController.saveWeighing(incomingId, weighingId, values),
    success: 'Penimbangan disimpan',
    onSaved,
  });
  const v = form.values;
  const net = v.actualGrossWeight !== null && v.actualPackagingWeight !== null ? round3(v.actualGrossWeight - v.actualPackagingWeight) : null;
  return (
    <Dialog open onClose={onClose} title={weighingId ? 'Ubah penimbangan' : 'Tambah penimbangan'} size="md"
      footer={<><Btn onClick={onClose}>Batal</Btn><Btn type="submit" form={form.id} variant="primary" icon="save" loading={pending}>Simpan</Btn></>}>
      <Form form={form} columns={2} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan"
        labels={{ incomingDetailId: 'Baris', boxCount: 'Jumlah box', writtenNetWeight: 'Netto di label', writtenGrossWeight: 'Bruto di label', actualPackagingWeight: 'Berat kemasan', actualGrossWeight: 'Bruto ditimbang' }}>
        <Wide><Choice<number> label="Baris (batch)" options={lines.map(l => ({ key: l.id, label: `${l.batchCode} · ${l.itemName}`, description: fmtQty(l.baseAmount, l.baseUnitCode) }))} {...form.field('incomingDetailId')} /></Wide>
        <Num label="Jumlah box" precision={0} {...form.field('boxCount')} />
        <Num label="Kadar air (%)" {...form.field('moistureContent')} />
        <Num label="Netto di label (kg)" {...form.field('writtenNetWeight')} />
        <Num label="Bruto di label (kg)" {...form.field('writtenGrossWeight')} />
        <Num label="Berat kemasan (kg)" {...form.field('actualPackagingWeight')} />
        <Num label="Bruto ditimbang (kg)" {...form.field('actualGrossWeight')}
          helpText={net !== null ? `Netto ${fmtQty(net, 'kg')} · selisih ${fmtSigned(round3(net - (v.writtenNetWeight ?? 0)), 'kg')}` : undefined} />
        <Wide><TextArea label="Catatan" autoGrow {...form.field('remarks')} /></Wide>
      </Form>
    </Dialog>
  );
}

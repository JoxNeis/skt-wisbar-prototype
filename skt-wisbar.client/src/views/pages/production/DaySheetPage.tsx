import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { Alert, DatePicker, Dialog, Form, TextArea } from 'enterract';
import { useAppForm } from '@/views/components/appForm';
import { DataTable } from '@/views/components/ListGrid';
import { Card, EmptyState, Filters, PageHeader, Wide } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, Tag } from '@/views/components/Tag';
import { LoadError, Loaded, Loading } from '@/views/components/feedback';
import { Choice, Num } from '@/views/components/fields';
import { options } from '@/views/components/options';
import { ScanField, ScanStep } from '@/views/components/flow';
import { Attachments, LockBar, SignOffHistory, SignPanel } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { productionUsageController, type DaySheetView, type PartKind, type PartView, type StagingBatch, type UsageLineView } from '@/controllers/production/ProductionUsageController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import { fmtDate, fmtQty, fmtTime, localDate, round3 } from '@/utils/format';
import dp from '@/views/components/documents.module.css';

const PART_LABEL: Record<PartKind, string> = { reject: 'Reject', waste: 'Waste', return: 'Retur' };
const PART_HUE = { reject: 'danger', waste: 'warning', return: 'teal' } as const;

export function DaySheetPage() {
  const { user } = useSession();
  const [params, setParams] = useSearchParams();
  const catalog = useQuery(() => catalogController.load());
  const productions = [...(catalog.data?.productions.values() ?? [])].filter(p => p.locationId === user?.locationId);
  const productionId = Number(params.get('production')) || productions[0]?.id || 0;
  const date = params.get('date') ?? localDate();
  const { data, error, reload } = useQuery(() => (productionId ? productionUsageController.forDay(productionId, date) : Promise.resolve(null)), [productionId, date]);
  const go = (p: number, d: string) => setParams({ production: String(p), date: d }, { replace: true });

  return (
    <>
      <PageHeader title="Lembar harian" crumbs={[{ label: 'Produksi' }, { label: 'Lembar harian' }]}
        subtitle="Satu lembar per produksi per hari: material yang diambil grup produksi dari staging, lalu reject, waste dan retur. Retur dikembalikan ke staging lewat plotting dan put away." />
      <Filters>
        <div style={{ width: 280 }}><Choice<number> label="Produksi" options={options(productions, p => p.id, p => `${p.code} · ${p.name}`)} value={productionId || null} onChange={v => v && go(v, date)} /></div>
        <div style={{ width: 200 }}><DatePicker label="Tanggal" value={date} onChange={v => v && go(productionId, v)} /></div>
      </Filters>
      {catalog.error ? <LoadError error={catalog.error} /> : !catalog.data ? <Loading />
        : !productionId ? <Card><EmptyState icon="factory" title="Tidak ada produksi di lokasi ini" /></Card>
        : <Loaded data={data} error={error}>{view => view && <DaySheet view={view} c={catalog.data!} reload={reload} />}</Loaded>}
    </>
  );
}

function DaySheet({ view, c, reload }: { view: DaySheetView; c: Catalog; reload: () => void }) {
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const sheet = view.sheet;
  const [part, setPart] = useState<{ kind: PartKind; usage: UsageLineView } | null>(null);

  if (!sheet) {
    return (
      <Card>
        <EmptyState icon="factory" title={`Lembar harian ${view.productionName} untuk ${fmtDate(view.date)} belum dibuka`}>
          {view.canManage
            ? <Btn variant="primary" icon="add" loading={pending} onClick={async () => { if (await run(() => productionUsageController.open(view.productionId, view.date), 'Lembar harian dibuka') !== null) reload(); }}>Buka lembar harian</Btn>
            : <span className="meta">Production Admin membuka lembar harian.</span>}
        </EmptyState>
      </Card>
    );
  }
  const draft = sheet.status === 'unsigned' && !sheet.isDeleted;
  const meta = view.meta!;
  const remove = async (kind: PartKind | 'usage', id: number) => { if (await run(() => productionUsageController.removeLine(sheet.id, kind, id), 'Baris dihapus') !== null) reload(); };

  return (
    <div className="stack">
      <Card title={<span className="code">{sheet.documentNumber}</span>} note={`${view.productionName} · ${fmtDate(view.date)}`} actions={<DocStatus status={sheet.status} deleted={sheet.isDeleted} />}>
        <div className="row-wrap">
          <Tag hue="info" icon="factory">{view.usages.length} pemakaian</Tag>
          <Tag hue="danger">{view.parts.filter(p => p.kind === 'reject').length} reject</Tag>
          <Tag hue="warning">{view.parts.filter(p => p.kind === 'waste').length} waste</Tag>
          <Tag hue="teal">{view.parts.filter(p => p.kind === 'return').length} retur</Tag>
          <span className="grow" />
          {view.productionReturnId
            ? <Btn size="sm" icon="description" onClick={() => navigate(href.request('production_return', view.productionReturnId!))}>Production return</Btn>
            : <Btn size="sm" icon="assignment_return" onClick={() => navigate(href.request('production_return', 'new'))}>Buat production return</Btn>}
          {view.productionRejectIds.map(id => <Btn key={id} size="sm" icon="description" onClick={() => navigate(href.request('production_reject', id))}>Production reject</Btn>)}
        </div>
      </Card>
      {!draft && meta.signed && <LockBar signed={meta.signed} extra={<span>Retur masih bisa dicatat dan dikembalikan ke staging.</span>} />}

      {view.returnsToPlot > 0 && (
        <Alert tone="info" title={`Retur ${fmtQty(view.returnsToPlot)} belum di-plot ke staging`}
          actions={<>
            {view.canPlot && <Btn size="sm" variant="primary" icon="grid_view" onClick={() => navigate(href.plotting('production_group_usage', sheet.id))}>Plotting retur</Btn>}
            <Btn size="sm" icon="move_to_inbox" onClick={() => navigate(href.putAway('production_group_usage', sheet.id))}>Put away</Btn>
          </>}>
          Retur menaikkan stok staging setelah di-plot dan put away ditandatangani.
        </Alert>
      )}

      {draft && view.canRecord && <UsageScanner view={view} c={c} sheetId={sheet.id} onAdded={reload} />}

      <Card title="Pemakaian" note="Material yang diambil grup dari staging" flush>
        <DataTable<UsageLineView> rows={view.usages} rowKey={u => u.id} label="Pemakaian" emptyText="Belum ada pemakaian. Scan label box saat grup mengambil material dari staging."
          columns={[
            { key: 'groupLabel', header: 'Grup', width: 150 },
            { key: 'batchCode', header: 'Batch', width: 220, render: u => <><span className="code">{u.batchCode}</span> <span className="meta">{u.itemCode} {u.itemName}</span></> },
            { key: 'amount', header: 'Jumlah', width: 100, align: 'end', render: u => <strong>{fmtQty(u.amount, u.unitCode)}</strong> },
            { key: 'boxCount', header: 'Box', width: 60, align: 'end' },
            { key: 'takenByName', header: 'Diambil / diberikan', width: 220, value: u => `${u.takenByName} · dari ${u.givenByName}` },
            { key: 'occurredAt', header: 'Jam', width: 70, value: u => fmtTime(u.occurredAt) },
            { key: 'rejected', header: 'Reject', width: 80, align: 'end', value: u => (u.rejected ? fmtQty(u.rejected) : null) },
            { key: 'wasted', header: 'Waste', width: 80, align: 'end', value: u => (u.wasted ? fmtQty(u.wasted) : null) },
            { key: 'returned', header: 'Retur', width: 80, align: 'end', value: u => (u.returned ? fmtQty(u.returned) : null) },
            { key: 'act', header: '', width: 250, sortable: false, render: u => view.canRecord && (
              <span className="row" style={{ gap: 2, justifyContent: 'flex-end' }}>
                {draft && <Btn size="sm" variant="ghost" onClick={() => setPart({ kind: 'reject', usage: u })}>Reject</Btn>}
                {draft && <Btn size="sm" variant="ghost" onClick={() => setPart({ kind: 'waste', usage: u })}>Waste</Btn>}
                <Btn size="sm" variant="ghost" onClick={() => setPart({ kind: 'return', usage: u })}>Retur</Btn>
                {draft && <Btn size="sm" variant="ghost" icon="delete" title="Hapus pemakaian" onClick={() => remove('usage', u.id)} />}
              </span>
            ) },
          ]} />
      </Card>

      <Card title="Reject, waste dan retur" flush>
        <DataTable<PartView> rows={view.parts} rowKey={p => `${p.kind}-${p.id}`} label="Reject, waste dan retur" emptyText="Belum ada reject, waste atau retur."
          columns={[
            { key: 'kind', header: 'Jenis', width: 100, render: p => <Tag hue={PART_HUE[p.kind]}>{PART_LABEL[p.kind]}</Tag> },
            { key: 'groupLabel', header: 'Grup', width: 140 },
            { key: 'batchCode', header: 'Batch', width: 200, render: p => <><span className="code">{p.batchCode}</span> <span className="meta">{p.itemName}</span></> },
            { key: 'amount', header: 'Jumlah', width: 100, align: 'end', render: p => <strong>{fmtQty(p.amount, p.unitCode)}</strong> },
            { key: 'byName', header: 'Oleh', width: 200, value: p => (p.receivedByName ? `${p.byName} · diterima ${p.receivedByName}` : p.byName) },
            { key: 'remarks', header: 'Catatan', width: 180 },
            { key: 'plotted', header: 'Di-plot', width: 90, align: 'end', value: p => (p.kind === 'return' ? fmtQty(p.plotted) : null) },
            { key: 'putAway', header: 'Put away', width: 90, align: 'end', value: p => (p.kind === 'return' ? fmtQty(p.putAway) : null) },
            { key: 'act', header: '', width: 60, sortable: false, render: p => view.canRecord && draft && p.plotted === 0 && <Btn size="sm" variant="ghost" icon="delete" title="Hapus" onClick={() => remove(p.kind, p.id)} /> },
          ]} />
      </Card>

      <SignPanel meta={meta} onDone={reload} what="lembar harian" />
      <SignOffHistory signOffs={meta.signOffs} />
      <Attachments meta={meta} onDone={reload} />
      {part && <PartDialog sheetId={sheet.id} kind={part.kind} usage={part.usage} view={view} c={c} onClose={() => setPart(null)} onDone={() => { setPart(null); reload(); }} />}
      <p className="meta">Stok staging berkurang lewat production order dan bertambah lewat retur; lembar harian sendiri tidak mengubah stok. <AppLink to={href.requests('production_order')}>Production order</AppLink></p>
    </div>
  );
}

type Box = Awaited<ReturnType<typeof productionUsageController.resolveBox>>;

/** Usage in fixed steps: 1. scan the box label, 2. who takes it for which group and how much. */
function UsageScanner({ view, c, sheetId, onAdded }: { view: DaySheetView; c: Catalog; sheetId: number; onAdded: () => void }) {
  const { run } = useCommand();
  const [box, setBox] = useState<Box | null>(null);
  const scan = async (code: string) => {
    const b = await run(() => productionUsageController.resolveBox(sheetId, code));
    if (b) setBox(b);
  };
  return (
    <Card title="Catat pemakaian" note="Langkah tetap: 1. scan label box, 2. isi grup, pengambil dan jumlah">
      <div className={dp.countLayout}>
        <div className="stack">
          <div className="stack-sm" style={{ gap: 0 }}>
            <ScanStep n={1} state={box ? 'done' : 'now'} label={box ? 'Label box' : 'Scan label box di staging'} value={box ? box.batchCode : undefined} />
            <ScanStep n={2} state={box ? 'now' : 'todo'} label="Grup, pengambil dan jumlah" />
          </div>
          {!box && <ScanField autoFocus placeholder="Scan label box" onScan={scan} demo={view.stagingBatches.slice(0, 6).map(b => ({ label: b.batchCode, code: b.demoLabel }))} />}
          {box && <UsageForm key={`${box.batchId}-${box.boxNumber}`} box={box} view={view} c={c} sheetId={sheetId} onCancel={() => setBox(null)} onAdded={() => { setBox(null); onAdded(); }} />}
        </div>
        <div>
          <h3 style={{ marginBottom: 8 }}>Stok di staging</h3>
          <DataTable<StagingBatch> rows={view.stagingBatches} rowKey={b => b.batchId} label="Stok di staging" emptyText="Staging kosong. Material masuk lewat production order."
            columns={[
              { key: 'batchCode', header: 'Batch', width: 120, code: true },
              { key: 'itemName', header: 'Item', width: 170 },
              { key: 'current', header: 'Stok', width: 110, align: 'end', value: b => fmtQty(b.current, b.unitCode) },
            ]} />
        </div>
      </div>
    </Card>
  );
}

type UsageValues = { groupId: number | null; takenBy: number | null; givenBy: number | null; boxCount: number | null; amount: number | null; unitOfMeasurementId: number | null; remarks: string | null };

function UsageForm({ box, view, c, sheetId, onCancel, onAdded }: { box: Box; view: DaySheetView; c: Catalog; sheetId: number; onCancel: () => void; onAdded: () => void }) {
  const firstGroup = view.groups[0];
  const { form, pending } = useAppForm<UsageValues, void>({
    initialValues: {
      groupId: firstGroup?.id ?? null, takenBy: firstGroup?.members[0]?.id ?? null, givenBy: view.stagingStaff[0]?.id ?? null,
      boxCount: 1, amount: box.amount, unitOfMeasurementId: box.unitOfMeasurementId, remarks: null,
    },
    required: ['groupId', 'takenBy', 'givenBy', 'amount', 'unitOfMeasurementId'],
    save: values => productionUsageController.addUsage(sheetId, { ...values, batchId: box.batchId }),
    success: `${box.batchCode}: pemakaian dicatat`,
    onSaved: onAdded,
  });
  const group = view.groups.find(g => g.id === form.values.groupId);
  return (
    <>
      <div className={dp.scanned}><div className="grow"><div className="strong"><span className="code">{box.itemCode}</span> {box.itemName}</div><div className="meta">Batch <span className="code">{box.batchCode}</span>{box.boxNumber ? ` · box ${box.boxNumber}` : ''}</div></div></div>
      <Form form={form} columns={2} errorSummary errorSummaryTitle="Periksa isian berikut"
        labels={{ groupId: 'Grup produksi', takenBy: 'Diambil oleh', givenBy: 'Diberikan oleh', amount: 'Jumlah', unitOfMeasurementId: 'Satuan' }}>
        <Choice<number> label="Grup produksi" options={view.groups.map(g => ({ key: g.id, label: g.label }))} {...form.field('groupId')}
          onChange={v => form.setValues({ groupId: v, takenBy: view.groups.find(g => g.id === v)?.members[0]?.id ?? null })} />
        <Choice<number> label="Diambil oleh (anggota grup)" options={(group?.members ?? []).map(m => ({ key: m.id, label: m.name }))} {...form.field('takenBy')} />
        <Choice<number> label="Diberikan oleh (staging)" options={view.stagingStaff.map(m => ({ key: m.id, label: m.name }))} {...form.field('givenBy')} />
        <Num label="Jumlah box" precision={0} {...form.field('boxCount')} />
        <Num label="Jumlah" {...form.field('amount')} />
        <Choice<number> label="Satuan" options={c.unitsOfItem(c.batch(box.batchId)?.itemId ?? 0).map(u => ({ key: u.id, label: u.code }))} {...form.field('unitOfMeasurementId')} />
        <Wide><TextArea label="Catatan" autoGrow {...form.field('remarks')} /></Wide>
        <Wide>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <Btn variant="ghost" icon="restart_alt" onClick={onCancel}>Scan ulang</Btn>
            <Btn type="submit" variant="primary" icon="add" loading={pending}>Catat pemakaian</Btn>
          </div>
        </Wide>
      </Form>
    </>
  );
}

type PartValues = { amount: number | null; unitOfMeasurementId: number | null; remarks: string | null; returnedBy: number | null; receivedBy: number | null };

function PartDialog({ sheetId, kind, usage, view, c, onClose, onDone }: { sheetId: number; kind: PartKind; usage: UsageLineView; view: DaySheetView; c: Catalog; onClose: () => void; onDone: () => void }) {
  const group = view.groups.find(g => g.id === usage.groupId);
  const left = round3(usage.base - usage.rejected - usage.wasted - usage.returned);
  const { form, pending } = useAppForm<PartValues, void>({
    initialValues: {
      amount: null, unitOfMeasurementId: c.item(usage.itemId)?.unitOfMeasurementId ?? usage.unitOfMeasurementId, remarks: null,
      returnedBy: group?.members[0]?.id ?? null, receivedBy: view.stagingStaff[0]?.id ?? null,
    },
    required: kind === 'return' ? ['amount', 'unitOfMeasurementId', 'returnedBy', 'receivedBy'] : ['amount', 'unitOfMeasurementId'],
    save: values => productionUsageController.addPart(sheetId, kind, {
      usageLineId: usage.id, ...values, returnedBy: kind === 'return' ? values.returnedBy : null, receivedBy: kind === 'return' ? values.receivedBy : null,
    }),
    success: `${PART_LABEL[kind]} dicatat`,
    onSaved: onDone,
  });
  return (
    <Dialog open onClose={onClose} size="md" title={`${PART_LABEL[kind]} · ${usage.batchCode}`}
      footer={<><Btn onClick={onClose}>Batal</Btn><Btn type="submit" form={form.id} variant="primary" icon="save" loading={pending}>Simpan</Btn></>}>
      <div className="stack">
        <p className="meta">{usage.groupLabel} mengambil {fmtQty(usage.base, usage.baseUnitCode)} {usage.itemName}; sisa yang bisa dicatat {fmtQty(left, usage.baseUnitCode)}.</p>
        <Form form={form} columns={2} errorSummary errorSummaryTitle="Periksa isian berikut"
          labels={{ amount: 'Jumlah', unitOfMeasurementId: 'Satuan', returnedBy: 'Dikembalikan oleh', receivedBy: 'Diterima oleh' }}>
          <Num label="Jumlah" {...form.field('amount')} />
          <Choice<number> label="Satuan" options={c.unitsOfItem(usage.itemId).map(u => ({ key: u.id, label: u.code }))} {...form.field('unitOfMeasurementId')} />
          {kind === 'return' && <>
            <Choice<number> label="Dikembalikan oleh" options={(group?.members ?? []).map(m => ({ key: m.id, label: m.name }))} {...form.field('returnedBy')} />
            <Choice<number> label="Diterima oleh (staging)" options={view.stagingStaff.map(m => ({ key: m.id, label: m.name }))} {...form.field('receivedBy')} />
          </>}
          <Wide><TextArea label="Catatan" autoGrow {...form.field('remarks')} /></Wide>
        </Form>
      </div>
    </Dialog>
  );
}

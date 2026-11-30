import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert, DatePicker, Form, TextField, useGridRows, type GridColumn } from 'enterract';
import { useAppForm } from '@/views/components/appForm';
import { DataTable } from '@/views/components/ListGrid';
import { LineEditor } from '@/views/components/LineEditor';
import { liveRows } from '@/views/components/gridRows';
import { ChooseRowsDialog } from '@/views/components/ChooseRowsDialog';
import { Card, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag, Tag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice, ConfirmDialog } from '@/views/components/fields';
import { Progress, ProposalShell, ScanTask } from '@/views/components/flow';
import fs from '@/views/components/flow.module.css';
import { Attachments, HeadGrid, LockBar, SignOffHistory, SignPanel, StepTracker, type TrackStep } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { href, requestTypeOfSlug } from '@/views/app/links';
import { requestController, type AllocationProposal, type AllocationView, type HandoverDue, type HandoverView, type InventoryOption, type PickingView, type RequestFull, type RequestLineView } from '@/controllers/request/RequestController';
import { BinBadge } from '@/views/pages/inbound/BinBadge';
import { fmtDate, fmtDateTime, fmtQty, naturalCompare, round3 } from '@/utils/format';
import { NotFoundPage } from '@/views/pages/shell/NotFoundPage';
import { REQUEST_INFO } from './requestInfo';

export function RequestPage() {
  const { type: slug, id } = useParams();
  const type = requestTypeOfSlug(slug);
  const [exclude, setExclude] = useState<number[]>([]);
  const { data, error, reload } = useQuery(() => requestController.get(id, exclude), [id, exclude.join(',')]);
  if (!type) return <NotFoundPage />;
  return <Loaded data={data} error={error}>{full => <RequestDocument full={full} reload={reload} exclude={exclude} setExclude={setExclude} />}</Loaded>;
}

function RequestDocument({ full, reload, exclude, setExclude }: { full: RequestFull; reload: () => void; exclude: number[]; setExclude: (x: number[]) => void }) {
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const r = full.request;
  const info = REQUEST_INFO[full.type];
  const isOut = full.type === 'outbound';
  const signed = r.status !== 'unsigned';
  const [dialog, setDialog] = useState<null | 'cancel' | 'complete'>(null);
  const [choose, setChoose] = useState<AllocationProposal | null>(null);
  const sumOf = (f: (l: RequestFull['lines'][number]) => number) => round3(full.lines.reduce((a, l) => a + f(l), 0));
  const base = sumOf(l => l.base);
  const reserved = sumOf(l => l.reserved);
  const picked = sumOf(l => l.picked);
  const handed = sumOf(l => l.handedOver);
  const draftPickings = full.pickings.filter(p => p.picking.status === 'unsigned' && !p.picking.isDeleted);
  const done = r.requestStatus === 'completed';

  const steps: TrackStep[] = [
    { label: 'Permintaan', state: signed ? 'signed' : 'current' },
    { label: 'Alokasi', state: !signed ? 'todo' : reserved + picked >= base || done ? 'done' : 'current' },
    { label: 'Picking', state: !signed || (!reserved && !picked) ? 'todo' : picked >= base || done ? 'done' : 'current' },
    { label: 'Tanda tangan picking', state: !picked ? 'todo' : draftPickings.length ? 'current' : 'done' },
    { label: isOut ? 'Handover ke sopir' : 'Handover', state: !picked ? 'todo' : handed >= picked && !full.handoversDue.length ? 'done' : 'current' },
    ...(isOut ? [] : [{ label: 'Plotting dan put away', state: (done ? 'signed' : handed > 0 ? 'current' : 'todo') as TrackStep['state'] }]),
  ];

  const acceptProposal = async (proposals: AllocationProposal[]) => {
    const rows = proposals.flatMap(p => p.picks.map(k => ({ requestDetailId: p.requestDetailId, inventoryId: k.inventoryId, amount: k.amount })));
    if (await run(() => requestController.allocate(r.id, rows), 'Stok dicadangkan') !== null) { setChoose(null); if (exclude.length) setExclude([]); else reload(); }
  };

  return (
    <>
      <PageHeader title={r.documentNumber} crumbs={[{ label: 'Permintaan' }, { label: info.title, to: href.requests(full.type) }, { label: r.documentNumber }]}
        badges={<><DocStatus status={r.status} deleted={r.isDeleted} />{signed && <StatusTag kind="request" value={r.requestStatus} />}</>}
        subtitle={`${info.title} · ${full.fromLabel} → ${full.toLabel}${full.productionName ? ` · ${full.productionName}` : ''}${full.productionDate ? ` · ${fmtDate(full.productionDate)}` : ''}`}
        actions={<>
          {!signed && !r.isDeleted && full.permissions.edit && full.meta.isCreator && <Btn icon="edit" onClick={() => navigate(href.requestEdit(full.type, r.id))}>Ubah draft</Btn>}
          {full.canComplete && <Btn icon="task_alt" onClick={() => setDialog('complete')}>Tutup dengan kekurangan</Btn>}
          {full.canCancel && <Btn variant="danger" icon="cancel" onClick={() => setDialog('cancel')}>Batalkan permintaan</Btn>}
        </>} />
      <StepTracker steps={steps} />
      {signed && <LockBar signed={full.meta.signed} />}
      {r.requestStatus === 'cancelled' && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Permintaan dibatalkan">Semua stok yang dicadangkan sudah dilepas.</Alert></div>}
      {done && <div style={{ marginBottom: 16 }}><Alert tone="success" title={isOut ? 'Selesai: barang sudah diserahkan ke sopir' : 'Selesai: semua barang sudah di bin tujuan'} /></div>}

      <div className="stack">
        <Card title="Baris" note={r.remarks ?? `${full.lines.length} baris`} flush>
          <DataTable<RequestLineView> rows={full.lines} rowKey={l => l.id} label="Baris permintaan"
            columns={[
              { key: 'itemCode', header: 'Item', width: 240, render: l => <><span className="code">{l.itemCode}</span> {l.itemName}{l.remarks && <span className="meta"> · {l.remarks}</span>}</> },
              { key: 'batchCode', header: 'Batch', width: 110, render: l => (l.batchCode ? <span className="code">{l.batchCode}</span> : <span className="muted">FEFO</span>) },
              { key: 'base', header: 'Diminta', width: 110, align: 'end', render: l => <strong>{fmtQty(l.base, l.baseUnitCode)}</strong> },
              { key: 'reserved', header: 'Dicadangkan', width: 110, align: 'end', value: l => fmtQty(l.reserved) },
              { key: 'picked', header: 'Di-pick', width: 90, align: 'end', value: l => fmtQty(l.picked) },
              { key: 'handedOver', header: 'Diserahkan', width: 100, align: 'end', value: l => fmtQty(l.handedOver) },
              { key: 'delivered', header: isOut ? 'Terkirim' : 'Put away', width: 100, align: 'end', value: l => fmtQty(isOut ? l.delivered : l.putAway) },
              { key: 'open', header: 'Belum dialokasi', width: 130, align: 'end', render: l => (l.open ? <strong>{fmtQty(l.open, l.baseUnitCode)}</strong> : '—') },
              { key: 'progress', header: 'Progres', width: 190, sortable: false, render: l => <Progress value={l.delivered} total={l.base} /> },
            ]} />
        </Card>

        {!signed && <SignPanel meta={full.meta} onDone={reload} onDeleted={() => navigate(href.requests(full.type))} what="permintaan" />}

        {/* ---------- 1. allocation */}
        {r.isOpenForWork && full.proposals.length > 0 && (
          <div>
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
              <h2>Alokasi: WisBar mengusulkan stok yang diambil (FEFO, lalu FIFO)</h2>
              <div className="row">
                {exclude.length > 0 && <Btn size="sm" variant="ghost" icon="restart_alt" onClick={() => setExclude([])}>Pakai lagi bin yang dikecualikan</Btn>}
                {full.proposals.some(p => p.picks.length) && <Btn variant="primary" icon="done_all" loading={pending} onClick={() => acceptProposal(full.proposals.filter(p => p.picks.length))}>Terima semua usulan</Btn>}
              </div>
            </div>
            {full.proposals.map(p => (
              <ProposalShell key={p.requestDetailId} icon="inventory_2" title={<><span className="code">{p.itemCode}</span> {p.itemName}</>} sub={p.batchCode ? <>Batch <span className="code">{p.batchCode}</span></> : 'Batch dipilih gudang'}
                quantity={p.open} unit={p.unitCode} quantityNote="perlu dialokasi" rules={['Batch released', 'Belum kedaluwarsa', 'FEFO lalu FIFO']}
                footer={<>
                  <Btn variant="ghost" icon="tune" onClick={() => setChoose(p)}>Atur sendiri</Btn>
                  <Btn variant="danger" icon="close" disabled={!p.picks.length} onClick={() => setExclude([...new Set([...exclude, ...p.picks.map(k => k.inventoryId)])])}>Usulkan stok lain</Btn>
                  <Btn variant="primary" icon="check" loading={pending} disabled={!p.picks.length} onClick={() => acceptProposal([p])}>Terima usulan</Btn>
                </>}>
                {p.picks.length > 0 && (
                  <DataTable<AllocationProposal['picks'][number]> rows={p.picks} rowKey={k => k.inventoryId} label="Stok yang diusulkan"
                    columns={[
                      { key: 'binCode', header: 'Bin', width: 120, render: k => <><strong className="code">{k.binCode}</strong> <span className="meta">{k.warehouseCode}</span></> },
                      { key: 'batchCode', header: 'Batch', width: 120, code: true },
                      { key: 'expiryDate', header: 'Kedaluwarsa', width: 120, value: k => fmtDate(k.expiryDate) },
                      { key: 'filledAt', header: 'Masuk bin', width: 120, value: k => fmtDate(k.filledAt) },
                      { key: 'amount', header: 'Ambil', width: 110, align: 'end', render: k => <strong>{fmtQty(k.amount, p.unitCode)}</strong> },
                      { key: 'available', header: 'Tersedia', width: 110, align: 'end', value: k => fmtQty(k.available) },
                    ]} />
                )}
                {p.short > 0 && <Alert tone="warning" title={`Stok tidak cukup: kurang ${fmtQty(p.short, p.unitCode)}`}>Yang ada bisa dicadangkan sekarang; sisanya tetap terbuka.</Alert>}
              </ProposalShell>
            ))}
          </div>
        )}
        {r.isOpenForWork && !full.permissions.allocate && full.lines.some(l => l.open > 0) && <Alert tone="info" title="Alokasi dilakukan Warehouse Admin" />}

        {full.allocations.length > 0 && (
          <Card title="Stok dicadangkan" note="Alokasi menahan stok sampai di-pick atau dilepas" flush>
            <DataTable<AllocationView> rows={[...full.allocations].sort((a, b) => naturalCompare(a.binCode, b.binCode))} rowKey={a => a.id} label="Stok dicadangkan"
              columns={[
                { key: 'binCode', header: 'Bin', width: 120, render: a => <><strong className="code">{a.binCode}</strong> <span className="meta">{a.warehouseCode}</span></> },
                { key: 'batchCode', header: 'Batch', width: 120, code: true },
                { key: 'itemName', header: 'Item', width: 170 },
                { key: 'expiryDate', header: 'Kedaluwarsa', width: 110, value: a => fmtDate(a.expiryDate) },
                { key: 'amount', header: 'Jumlah', width: 100, align: 'end', value: a => fmtQty(a.amount, a.unitCode) },
                { key: 'pickedAmount', header: 'Di-pick', width: 100, align: 'end', value: a => (a.pickedAmount === null ? null : fmtQty(a.pickedAmount, a.unitCode)) },
                { key: 'status', header: 'Status', width: 140, render: a => <StatusTag kind="allocation" value={a.status} /> },
                { key: 'reservedByName', header: 'Oleh', width: 200, value: a => `${a.reservedByName} · ${fmtDateTime(a.reservedAt)}` },
                { key: 'act', header: '', width: 100, sortable: false, render: a => a.status === 'reserved' && full.permissions.allocate && (
                  <Btn size="sm" variant="ghost" icon="bookmark_remove" onClick={async () => { if (await run(() => requestController.release(a.id), 'Alokasi dilepas') !== null) reload(); }}>Lepas</Btn>
                ) },
              ]} />
          </Card>
        )}

        {/* ---------- 2. picking */}
        {full.pickTasks.length > 0 && (
          <Card title="Picking" note="Di setiap bin, langkah tetap: 1. scan label item, 2. scan bin, 3. isi jumlah yang diambil. Satu picking per gudang asal.">
            {!full.permissions.pick && <div style={{ marginBottom: 12 }}><Alert tone="info" title="Picking dilakukan staf gudang">Ganti persona ke Warehouse Staff.</Alert></div>}
            <div className={fs.taskGrid}>
              {[...full.pickTasks].sort((a, b) => naturalCompare(a.binCode, b.binCode)).map((t, i) => (
                <ScanTask key={t.id} binCode={t.binCode} place={`${t.warehouseCode} · ambil dari bin`} badge={<BinBadge binType={t.binType} />} first={i === 0} busy={pending} less="short" verb="Pick"
                  itemCode={t.itemCode} itemName={t.itemName} batchCode={t.batchCode} amount={t.amount} unit={t.unitCode} demoLabel={full.permissions.pick ? t.demoLabel : undefined}
                  onConfirm={async sc => { if (await run(() => requestController.pick(t.id, sc), `${fmtQty(sc.amount, t.unitCode)} diambil dari ${t.binCode}`) !== null) reload(); }} />
              ))}
            </div>
          </Card>
        )}
        {full.pickings.map(p => <PickingCard key={p.picking.id} view={p} canEdit={full.permissions.pick} reload={reload} />)}

        {/* ---------- 3. handover */}
        {full.handoversDue.map(due => <HandoverForm key={due.pickingId} due={due} canAct={full.permissions.handover} onDone={reload} />)}
        {full.handovers.map(h => <HandoverCard key={h.handover.id} view={h} isOut={isOut} canPlot={full.permissions.plot} reload={reload} />)}

        {signed && <SignOffHistory signOffs={full.meta.signOffs} />}
        <Attachments meta={full.meta} onDone={reload} />
      </div>

      {choose && <ChooseStockDialog p={choose} busy={pending} onClose={() => setChoose(null)} onSubmit={rows => acceptProposal([{ ...choose, picks: rows }])} />}
      <ConfirmDialog open={dialog === 'cancel'} title={`Batalkan ${r.documentNumber}?`} confirmLabel="Batalkan permintaan" tone="danger" busy={pending} onClose={() => setDialog(null)}
        reason={{ label: 'Alasan', required: true }}
        onConfirm={async reason => { setDialog(null); if (await run(() => requestController.cancel(r.id, reason), 'Permintaan dibatalkan') !== null) reload(); }}>
        <p>Semua alokasi yang belum di-pick dilepas. Permintaan tidak bisa dilanjutkan lagi.</p>
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'complete'} title={`Tutup ${r.documentNumber}?`} confirmLabel="Tutup permintaan" busy={pending} onClose={() => setDialog(null)}
        reason={{ label: 'Kenapa kekurangannya diterima?', required: true }}
        onConfirm={async reason => { setDialog(null); if (await run(() => requestController.complete(r.id, reason), 'Permintaan ditutup') !== null) reload(); }}>
        <p>Permintaan ditandai selesai walaupun belum terpenuhi semua.</p>
      </ConfirmDialog>
    </>
  );
}

function PickingCard({ view, canEdit, reload }: { view: PickingView; canEdit: boolean; reload: () => void }) {
  const { run } = useCommand();
  const draft = view.picking.status === 'unsigned' && !view.picking.isDeleted;
  return (
    <>
      <Card title={`Picking ${view.picking.documentNumber}`} note={`dari ${view.warehouseCode}`} actions={<DocStatus status={view.picking.status} deleted={view.picking.isDeleted} />} flush>
        <DataTable<PickingView['lines'][number]> rows={view.lines} rowKey={l => l.id} label={`Picking ${view.picking.documentNumber}`}
          columns={[
            { key: 'binCode', header: 'Bin', width: 110, render: l => <strong className="code">{l.binCode}</strong> },
            { key: 'batchCode', header: 'Batch', width: 120, code: true },
            { key: 'itemName', header: 'Item', width: 180 },
            { key: 'reserved', header: 'Dicadangkan', width: 120, align: 'end', value: l => fmtQty(l.reserved, l.unitCode) },
            { key: 'amount', header: 'Diambil', width: 200, align: 'end', render: l => (
              <span className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                <strong>{fmtQty(l.amount, l.unitCode)}</strong>
                {l.amount < l.reserved && <Tag hue="danger" icon="arrow_downward">Kurang {fmtQty(round3(l.reserved - l.amount))}</Tag>}
              </span>
            ) },
            { key: 'movedByName', header: 'Oleh', width: 160 },
            { key: 'act', header: '', width: 60, sortable: false, render: l => draft && canEdit && (
              <Btn size="sm" variant="ghost" icon="undo" title="Batalkan baris" onClick={async () => { if (await run(() => requestController.removePickLine(l.id), 'Baris picking dibatalkan') !== null) reload(); }} />
            ) },
          ]} />
      </Card>
      {draft ? <SignPanel meta={view.meta} onDone={reload} what="picking" /> : view.meta.signed && <LockBar signed={view.meta.signed} reversed={view.picking.status === 'reversed'} extra={<span>Stok bin sudah berkurang.</span>} />}
    </>
  );
}

type HandoverHead = {
  handedBy: number | null; receivedBy: number | null; receiverName: string | null; vehiclePlateNumber: string | null;
  estimatedArrivalDate: string | null; serviceName: string | null; remarks: string | null;
};
type HandoverLine = { pickingDetailId: number; batchCode: string; item: string; picked: number; unitCode: string; amount: number | null; remarks: string | null };

/** After the picking is signed: who hands what to whom (recounted). An outbound goes to the driver with our delivery note. */
function HandoverForm({ due, canAct, onDone }: { due: HandoverDue; canAct: boolean; onDone: () => void }) {
  const lines = useGridRows<HandoverLine>(due.lines.map(l => ({
    id: String(l.pickingDetailId), meta: undefined,
    data: { pickingDetailId: l.pickingDetailId, batchCode: l.batchCode, item: `${l.itemCode} ${l.itemName}`, picked: l.picked, unitCode: l.unitCode, amount: l.picked, remarks: null },
  })));
  const { form, pending } = useAppForm<HandoverHead, number>({
    initialValues: { handedBy: due.defaultHandedBy, receivedBy: due.receivers[0]?.id ?? null, receiverName: null, vehiclePlateNumber: null, estimatedArrivalDate: null, serviceName: null, remarks: null },
    required: due.isOutbound ? ['handedBy', 'receiverName', 'vehiclePlateNumber', 'serviceName', 'estimatedArrivalDate'] : ['handedBy', 'receivedBy'],
    save: head => requestController.createHandover({
      pickingId: due.pickingId, ...head, receivedBy: due.isOutbound ? null : head.receivedBy, receiverName: due.isOutbound ? head.receiverName : null,
      lines: liveRows(lines).map(l => ({ pickingDetailId: l.pickingDetailId, amount: l.amount, remarks: l.remarks })),
    }),
    success: due.isOutbound ? 'Handover dan surat jalan dibuat' : 'Handover dibuat',
    onSaved: onDone,
  });
  const columns: GridColumn<HandoverLine, undefined>[] = [
    { field: 'batchCode', header: 'Batch', width: 130, render: v => <span className="code">{String(v)}</span> },
    { field: 'item', header: 'Item', width: 240 },
    { field: 'picked', header: 'Di-pick', width: 110, align: 'end', format: (v, row) => fmtQty(Number(v), row.data.unitCode) },
    { field: 'amount', header: 'Diserahkan', width: 130, editor: 'number', precision: 3, min: 0, align: 'end' },
    { field: 'remarks', header: 'Catatan', width: 220, editor: 'text' },
  ];
  return (
    <Card title={due.isOutbound ? `Serahkan ke sopir · ${due.pickingNumber}` : `Handover · ${due.pickingNumber} dari ${due.warehouseCode}`}
      note={due.isOutbound ? 'Muat barang, catat yang dimuat; surat jalan keluar dibuat otomatis' : `Ke ${due.toLabel}: hitung ulang bersama penerima`}
      footer={canAct && <div className="row" style={{ justifyContent: 'flex-end', width: '100%' }}><Btn type="submit" form={form.id} variant="primary" icon="how_to_reg" loading={pending}>Buat handover</Btn></div>}>
      {!canAct && <div style={{ marginBottom: 12 }}><Alert tone="info" title="Handover dibuat oleh Warehouse Admin" /></div>}
      <div className="stack">
        <Form form={form} columns={2} readOnly={!canAct} errorSummary errorSummaryTitle="Periksa isian berikut sebelum menyimpan"
          labels={{ handedBy: 'Diserahkan oleh', receivedBy: 'Diterima oleh', receiverName: 'Nama sopir', vehiclePlateNumber: 'Plat nomor', serviceName: 'Jasa ekspedisi', estimatedArrivalDate: 'Perkiraan tiba' }}>
          <Choice<number> label="Diserahkan oleh" options={due.givers.map(g => ({ key: g.id, label: g.name }))} {...form.field('handedBy')} />
          {due.isOutbound ? <>
            <TextField label="Nama sopir penerima" {...form.field('receiverName')} />
            <TextField label="Plat nomor kendaraan" inputClassName="code" {...form.field('vehiclePlateNumber')} onChange={v => form.setValue('vehiclePlateNumber', v ? v.toUpperCase() : null)} />
            <TextField label="Jasa ekspedisi" {...form.field('serviceName')} />
            <DatePicker label="Perkiraan tiba" {...form.field('estimatedArrivalDate')} />
          </> : (
            <Choice<number> label="Diterima oleh" helpText="Pengguna di gudang penerima dengan permission terima handover" options={due.receivers.map(g => ({ key: g.id, label: g.name }))} {...form.field('receivedBy')} />
          )}
        </Form>
        <LineEditor<HandoverLine> api={lines} columns={columns} fixedRows readOnly={!canAct} height="auto" label="Jumlah yang diserahkan" />
      </div>
    </Card>
  );
}

function HandoverCard({ view, isOut, canPlot, reload }: { view: HandoverView; isOut: boolean; canPlot: boolean; reload: () => void }) {
  const navigate = useNavigate();
  const h = view.handover;
  const signed = h.status === 'signed';
  const toPlot = view.lines.some(l => l.plotted + l.putAway < l.amount);
  return (
    <>
      <Card title={`Handover ${h.documentNumber}`} note={`${view.fromLabel} → ${view.toLabel}`}
        actions={<>
          <DocStatus status={h.status} deleted={h.isDeleted} />
          {view.deliveryNote && <Btn size="sm" icon="description" onClick={() => navigate(href.deliveryNote(view.deliveryNote!.id))}>Surat jalan {view.deliveryNote.documentNumber}</Btn>}
          {signed && !isOut && toPlot && canPlot && <Btn size="sm" variant="primary" icon="grid_view" onClick={() => navigate(href.plotting('handover', h.id))}>Plotting</Btn>}
          {signed && !isOut && <Btn size="sm" icon="move_to_inbox" onClick={() => navigate(href.putAway('handover', h.id))}>Put away</Btn>}
        </>} flush>
        <div style={{ padding: 16 }}>
          <HeadGrid items={[{ label: 'Diserahkan oleh', value: view.handedByName }, { label: 'Diterima oleh', value: view.receiverLabel }, { label: 'Waktu', value: fmtDateTime(h.handedOverAt) }]} />
        </div>
        <DataTable<HandoverView['lines'][number]> rows={view.lines} rowKey={l => l.id} label={`Handover ${h.documentNumber}`}
          columns={[
            { key: 'batchCode', header: 'Batch', width: 130, code: true },
            { key: 'itemName', header: 'Item', width: 200 },
            { key: 'picked', header: 'Di-pick', width: 110, align: 'end', value: l => fmtQty(l.picked, l.unitCode) },
            { key: 'amount', header: 'Diserahkan', width: 120, align: 'end', render: l => <strong>{fmtQty(l.amount, l.unitCode)}</strong> },
            ...(isOut ? [] : [
              { key: 'plotted', header: 'Di-plot', width: 100, align: 'end' as const, value: (l: HandoverView['lines'][number]) => fmtQty(l.plotted) },
              { key: 'putAway', header: 'Put away', width: 100, align: 'end' as const, value: (l: HandoverView['lines'][number]) => fmtQty(l.putAway) },
            ]),
            { key: 'remarks', header: 'Catatan', width: 220 },
          ]} />
      </Card>
      {h.status === 'unsigned' && !h.isDeleted && (
        <>
          {isOut && view.deliveryNote?.status !== 'signed' && <Alert tone="warning" title="Surat jalan keluar harus ditandatangani dulu">Buka surat jalannya; atasan pembuat menandatanganinya sebelum handover.</Alert>}
          <SignPanel meta={view.meta} onDone={reload} what="handover" />
        </>
      )}
    </>
  );
}

/** Choose the bins (stock records) to reserve by hand, with an amount each. */
function ChooseStockDialog({ p, busy, onClose, onSubmit }: { p: AllocationProposal; busy: boolean; onClose: () => void; onSubmit: (rows: Array<InventoryOption & { amount: number }>) => void }) {
  return (
    <ChooseRowsDialog title={`Pilih stok untuk ${p.itemCode}`} optionHeader="Bin dan batch" quantity={p.open} unit={p.unitCode} busy={busy} submitVerb="Cadangkan"
      intro="Batch harus released, belum kedaluwarsa dan ada di gudang asal. Ketik di sel untuk mencari bin atau batch."
      options={p.options.map(o => ({ key: o.inventoryId, label: `${o.binCode} · ${o.batchCode}`, max: o.available, description: `${o.warehouseCode} · exp ${fmtDate(o.expiryDate)} · tersedia ${fmtQty(o.available, p.unitCode)}` }))}
      prefill={p.picks.map(k => ({ key: k.inventoryId, amount: k.amount }))}
      onClose={onClose} onSubmit={rows => onSubmit(rows.map(r => ({ ...p.options.find(o => o.inventoryId === r.key)!, amount: r.amount })))} />
  );
}

import { useNavigate, useParams } from 'react-router';
import { Alert } from 'enterract';
import { DataTable } from '@/views/components/ListGrid';
import { AppLink } from '@/views/components/AppLink';
import { Card, EmptyState, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Progress, ScanTask } from '@/views/components/flow';
import fs from '@/views/components/flow.module.css';
import { Attachments, LockBar, SignOffHistory, SignPanel, StepTracker } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { parseSourceType, plottingController, type PlotSourceLine } from '@/controllers/inbound/PlottingController';
import { BinBadge } from './BinBadge';
import { putAwayController, type PutAwayLineView, type PutAwayView } from '@/controllers/inbound/PutAwayController';
import { fmtDateTime, fmtQty, naturalCompare } from '@/utils/format';
import { sourceHref } from './sourceLinks';

export function PutAwayPage() {
  const { type, id } = useParams();
  const { data, error, reload } = useQuery(() => putAwayController.forSource(parseSourceType(type), id), [type, id]);
  return <Loaded data={data} error={error}>{v => <PutAwayDocument view={v} reload={reload} />}</Loaded>;
}

function PutAwayDocument({ view, reload }: { view: PutAwayView; reload: () => void }) {
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const src = view.source;
  const pa = view.current?.putAway;
  const meta = view.current?.meta;
  const signed = pa?.status === 'signed';
  const toPlot = view.sourceLines.reduce((a, l) => a + l.open, 0);

  return (
    <>
      <PageHeader title={pa ? pa.documentNumber : `Put away ${src.documentNumber}`}
        crumbs={[{ label: 'Inbound' }, { label: 'Put away', to: href.putAways() }, { label: src.documentNumber }]}
        badges={pa ? <DocStatus status={pa.status} deleted={pa.isDeleted} /> : <StatusTag kind="putaway" value="none" />}
        subtitle={`${src.typeLabel} ${src.documentNumber} · ${src.label}${pa ? '' : ' · dokumen put away dibuat saat bin pertama dikonfirmasi'}`}
        actions={<>
          <Btn icon="description" onClick={() => navigate(sourceHref(src.headerType, src.headerId))}>Buka {src.typeLabel.toLowerCase()}</Btn>
          {toPlot > 0 && <Btn icon="grid_view" onClick={() => navigate(href.plotting(src.headerType, src.headerId))}>Plotting</Btn>}
        </>} />
      <StepTracker steps={[
        { label: 'Plotting', state: toPlot > 0 ? 'current' : 'done' },
        { label: 'Scan: item → bin → jumlah', state: view.tasks.length ? 'current' : pa ? 'done' : 'todo' },
        { label: 'Tanda tangan put away', state: signed ? 'signed' : pa && !view.tasks.length ? 'current' : 'todo' },
      ]} />
      {signed && <LockBar signed={meta!.signed} reversed={pa?.status === 'reversed'} extra={<span>Stok bin sudah bertambah.</span>} />}
      {!view.canScan && !signed && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Hanya baca untuk persona ini">Scan put away dilakukan oleh staf gudang atau staging.</Alert></div>}

      <div className="stack">
        <Card title="Tugas put away" note={view.tasks.length ? `${view.tasks.length} bin menunggu · langkah tetap: 1. scan label item, 2. scan bin, 3. isi jumlah` : 'Tidak ada yang menunggu'}>
          {view.tasks.length ? (
            <div className={fs.taskGrid}>
              {[...view.tasks].sort((a, b) => naturalCompare(a.binCode, b.binCode)).map((t, i) => (
                <ScanTask key={t.id} binCode={t.binCode} place={`${t.warehouseCode} · bawa ke bin`} badge={<BinBadge binType={t.binType} />} first={i === 0} busy={pending} less="partial" verb="Put away" pallet
                  itemCode={t.itemCode} itemName={t.itemName} batchCode={t.batchCode} amount={t.amount} unit={t.unitCode} demoLabel={view.canScan ? t.demoLabel : undefined}
                  onConfirm={async sc => { if (await run(() => putAwayController.confirm(t.id, sc), `${fmtQty(sc.amount, t.unitCode)} masuk ${t.binCode}`) !== null) reload(); }}
                  onCannot={view.canScan ? async reason => { if (await run(() => plottingController.cancel(t.id, reason), `${t.binCode} dilewati: rencanakan bin lain`) !== null) reload(); } : undefined} />
              ))}
            </div>
          ) : toPlot > 0 ? <p className="meta">Plot dulu barangnya; bin yang harus diisi muncul di sini.</p> : <EmptyState icon="done_all" title="Semua yang di-plot sudah ada di bin-nya" />}
        </Card>

        <Card title="Progres" note="Total → direncanakan → sudah put away, per baris sumber" flush>
          <DataTable<PlotSourceLine> rows={view.sourceLines} rowKey={l => l.sourceLineId} label="Progres"
            columns={[
              { key: 'itemCode', header: 'Item', width: 240, value: l => `${l.itemCode} ${l.itemName}` },
              { key: 'batchCode', header: 'Batch', width: 120, code: true },
              { key: 'targetLabel', header: 'Tujuan', width: 200 },
              { key: 'total', header: 'Total', width: 110, align: 'end', value: l => fmtQty(l.total, l.unitCode) },
              { key: 'plotted', header: 'Direncanakan', width: 120, align: 'end', value: l => fmtQty(l.plotted, l.unitCode) },
              { key: 'putAway', header: 'Put away', width: 110, align: 'end', render: l => <strong>{fmtQty(l.putAway, l.unitCode)}</strong> },
              { key: 'progress', header: 'Progres', width: 200, sortable: false, render: l => <Progress value={l.putAway} total={l.total} /> },
            ]} />
        </Card>

        {view.current && (
          <Card title={`Baris ${view.current.putAway.documentNumber}`} note="Yang sudah dikonfirmasi di bin" flush>
            <DataTable<PutAwayLineView> rows={view.current.lines} rowKey={l => l.id} label="Baris put away" emptyText="Belum ada baris."
              columns={[
                { key: 'binCode', header: 'Bin', width: 120, render: l => <><strong className="code">{l.binCode}</strong> <span className="meta">{l.warehouseCode}</span></> },
                { key: 'itemName', header: 'Item', width: 180 },
                { key: 'batchCode', header: 'Batch', width: 120, code: true },
                { key: 'amount', header: 'Jumlah', width: 110, align: 'end', value: l => fmtQty(l.amount, l.unitCode) },
                { key: 'palletCount', header: 'Pallet', width: 80, align: 'end' },
                { key: 'movedByName', header: 'Oleh', width: 220, value: l => `${l.movedByName} · ${fmtDateTime(l.occurredAt)}` },
                { key: 'act', header: '', width: 60, sortable: false, render: l => !signed && view.canScan && <Btn size="sm" variant="ghost" icon="undo" title="Batalkan baris (rencana kembali menunggu)"
                  onClick={async () => { if (await run(() => putAwayController.removeLine(l.id), 'Baris dibatalkan') !== null) reload(); }} /> },
              ]} />
          </Card>
        )}
        {meta && <SignPanel meta={meta} blockers={view.blockers} onDone={reload} what="put away" />}
        {meta && <SignOffHistory signOffs={meta.signOffs} />}
        {meta && <Attachments meta={meta} onDone={reload} />}
        {view.history.length > 0 && (
          <Card title="Put away sebelumnya" flush>
            <DataTable<PutAwayView['history'][number]> rows={view.history} rowKey={h => h.id} label="Put away sebelumnya"
              columns={[
                { key: 'documentNumber', header: 'Dokumen', width: 170, render: h => <AppLink code to={href.document(h.id)}>{h.documentNumber}</AppLink> },
                { key: 'status', header: 'Status', width: 150, render: h => <DocStatus status={h.status} /> },
                { key: 'lineCount', header: 'Baris', width: 80, align: 'end' },
                { key: 'signedByName', header: 'Ditandatangani oleh', width: 200 },
              ]} />
          </Card>
        )}
      </div>
    </>
  );
}

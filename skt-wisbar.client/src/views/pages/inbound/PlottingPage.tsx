import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from 'enterract';
import { DataTable } from '@/views/components/ListGrid';
import { ChooseRowsDialog } from '@/views/components/ChooseRowsDialog';
import { Card, EmptyState, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag, Tag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ConfirmDialog } from '@/views/components/fields';
import { ProposalShell, RoomBar } from '@/views/components/flow';
import fs from '@/views/components/flow.module.css';
import { WarehouseMap } from '@/views/components/WarehouseMap';
import { StepTracker } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { parseSourceType, plottingController, type BinOption, type PlotSourceLine, type PlotSuggestion, type PlottingRow, type PlottingView } from '@/controllers/inbound/PlottingController';
import { inventoryController } from '@/controllers/inventory/InventoryController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import { fmtDateTime, fmtQty, naturalCompare, round3 } from '@/utils/format';
import { sourceHref } from './sourceLinks';

type Plan = { sourceLineId: number; binId: number; amount: number };

export function PlottingPage() {
  const { type, id } = useParams();
  const [exclude, setExclude] = useState<number[]>([]);
  const { data, error, reload } = useQuery(async () => {
    const sourceType = parseSourceType(type);
    return { view: await plottingController.forSource(sourceType, id, exclude), c: await catalogController.load() };
  }, [type, id, exclude.join(',')]);
  return <Loaded data={data} error={error}>{d => <PlottingDocument view={d.view} c={d.c} reload={reload} exclude={exclude} setExclude={setExclude} />}</Loaded>;
}

function PlottingDocument({ view, c, reload, exclude, setExclude }: { view: PlottingView; c: Catalog; reload: () => void; exclude: number[]; setExclude: (x: number[]) => void }) {
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const src = view.source;
  const open = view.lines.filter(l => l.open > 0);
  const [focusId, setFocusId] = useState<number | null>(null);
  const focused = open.find(l => l.sourceLineId === focusId) ?? open[0] ?? null;
  const suggestionOf = (l: PlotSourceLine) => view.suggestions.find(s => s.sourceLineId === l.sourceLineId);
  const [manual, setManual] = useState<PlotSourceLine | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);

  const focusedSuggestion = focused ? suggestionOf(focused) : undefined;
  const warehouseId = focusedSuggestion?.bins[0] ? c.warehouseOfBin(focusedSuggestion.bins[0].binId)?.id
    : focused ? c.warehouseOfBin(view.options[focused.sourceLineId]?.[0]?.binId ?? 0)?.id : undefined;
  const map = useQuery(() => (warehouseId ? inventoryController.map(warehouseId) : Promise.resolve([])), [warehouseId ?? 0]);
  const proposedTags: Record<number, string> = {};
  if (focused && focusedSuggestion) for (const b of focusedSuggestion.bins) proposedTags[b.binId] = `+${fmtQty(b.amount, focused.unitCode)}`;

  const save = async (plans: Plan[], what: string) => {
    if (await run(() => plottingController.save(src.headerType, src.headerId, plans), `${what} di-plot`) === null) return false;
    setManual(null);
    if (exclude.length) setExclude([]); else reload();
    return true;
  };
  const planned = view.plottings.filter(p => p.status === 'planned');

  return (
    <>
      <PageHeader title={`Plotting ${src.documentNumber}`} crumbs={[{ label: 'Inbound' }, { label: 'Plotting', to: href.plottings() }, { label: src.documentNumber }]}
        badges={<DocStatus status={src.status} />}
        subtitle={`${src.typeLabel} · ${src.label}`}
        actions={<>
          <Btn icon="description" onClick={() => navigate(sourceHref(src.headerType, src.headerId))}>Buka {src.typeLabel.toLowerCase()}</Btn>
          {planned.length > 0 && <Btn variant="primary" icon="move_to_inbox" onClick={() => navigate(href.putAway(src.headerType, src.headerId))}>Ke put away ({planned.length})</Btn>}
        </>} />
      <StepTracker steps={[
        { label: `${src.typeLabel} ditandatangani`, state: 'signed' },
        { label: 'Plotting', state: open.length ? 'current' : 'done' },
        { label: 'Put away', state: open.length && !planned.length ? 'todo' : planned.length ? 'current' : 'done' },
        { label: 'Tanda tangan put away', state: 'todo' },
      ]} />
      {!view.canPlot && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Hanya baca untuk persona ini">Plotting dibuat oleh Warehouse Admin (gudang) atau Staging Staff (produksi).</Alert></div>}

      <div className="stack">
        {open.length > 0 ? (
          <div className={fs.layout}>
            <div>
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <h2>Usulan WisBar</h2>
                {exclude.length > 0 && <Btn size="sm" variant="ghost" icon="restart_alt" onClick={() => setExclude([])}>Pakai lagi bin yang dikecualikan ({exclude.length})</Btn>}
              </div>
              {open.map(l => {
                const sug = suggestionOf(l);
                return <Proposal key={l.sourceLineId} line={l} sug={sug} focus={focused?.sourceLineId === l.sourceLineId} onFocus={() => setFocusId(l.sourceLineId)} canPlot={view.canPlot} busy={pending}
                  onAccept={() => sug && save(sug.bins.map(b => ({ sourceLineId: l.sourceLineId, binId: b.binId, amount: b.amount })), l.batchCode)}
                  onExclude={() => sug && setExclude([...new Set([...exclude, ...sug.bins.map(b => b.binId)])])}
                  onManual={() => setManual(l)} />;
              })}
            </div>
            <div className={fs.sticky}>
              <Card title={warehouseId ? `${c.warehouse(warehouseId)?.code} · tujuan` : 'Tujuan'} note={focused ? `${focused.itemCode} · batch ${focused.batchCode}` : undefined}>
                {map.data && map.data.length ? <WarehouseMap bins={map.data} compact proposed={proposedTags} /> : <span className="meta">Belum ada bin yang diusulkan.</span>}
                <p className="meta" style={{ marginTop: 8 }}>Lingkaran biru = bin yang diusulkan. WisBar mengisi bin sesuai urutan bin (sort sequence) di gudang tujuan.</p>
              </Card>
            </div>
          </div>
        ) : <Card><EmptyState icon="done_all" title="Semua baris sudah di-plot">{planned.length ? 'Lanjutkan ke put away: scan label item, scan bin, isi jumlah.' : null}</EmptyState></Card>}

        <Card title="Progres per baris" flush>
          <DataTable<PlotSourceLine> rows={view.lines} rowKey={l => l.sourceLineId} label="Progres per baris"
            columns={[
              { key: 'itemCode', header: 'Item', width: 240, value: l => `${l.itemCode} ${l.itemName}` },
              { key: 'batchCode', header: 'Batch', width: 120, code: true },
              { key: 'targetLabel', header: 'Tujuan', width: 220 },
              { key: 'total', header: 'Total', width: 110, align: 'end', value: l => fmtQty(l.total, l.unitCode) },
              { key: 'plotted', header: 'Direncanakan', width: 120, align: 'end', value: l => fmtQty(l.plotted, l.unitCode) },
              { key: 'putAway', header: 'Sudah put away', width: 130, align: 'end', value: l => fmtQty(l.putAway, l.unitCode) },
              { key: 'open', header: 'Belum di-plot', width: 120, align: 'end', render: l => (l.open ? <strong>{fmtQty(l.open, l.unitCode)}</strong> : '—') },
            ]} />
        </Card>

        <Card title="Plotting tercatat" note="Rencana bin per baris; dibatalkan tetap tercatat" flush>
          <DataTable<PlottingRow> rows={[...view.plottings].sort((a, b) => naturalCompare(a.binCode, b.binCode))} rowKey={p => p.id} label="Plotting tercatat" emptyText="Belum ada plotting."
            columns={[
              { key: 'binCode', header: 'Bin', width: 120, render: p => <><strong className="code">{p.binCode}</strong> <span className="meta">{p.warehouseCode}</span></> },
              { key: 'itemName', header: 'Item', width: 180 },
              { key: 'batchCode', header: 'Batch', width: 120, code: true },
              { key: 'amount', header: 'Jumlah', width: 110, align: 'end', value: p => fmtQty(p.amount, p.unitCode) },
              { key: 'status', header: 'Status', width: 220, render: p => <span className="row" style={{ gap: 6 }}><StatusTag kind="plotting" value={p.status} />{p.cancelReason && <span className="meta">{p.cancelReason}</span>}</span> },
              { key: 'reservedByName', header: 'Oleh', width: 200, value: p => `${p.reservedByName} · ${fmtDateTime(p.reservedAt)}` },
              { key: 'putAwayNumber', header: 'Put away', width: 150, code: true },
              { key: 'act', header: '', width: 120, sortable: false, render: p => view.canPlot && p.status === 'planned' && <Btn size="sm" variant="ghost" icon="cancel" onClick={() => setCancelId(p.id)}>Batalkan</Btn> },
            ]} />
        </Card>
      </div>

      {manual && <ChooseBinsDialog line={manual} options={view.options[manual.sourceLineId] ?? []} prefill={suggestionOf(manual)} busy={pending}
        onClose={() => setManual(null)} onSubmit={rows => save(rows.map(r => ({ sourceLineId: manual.sourceLineId, ...r })), manual.batchCode)} />}
      <ConfirmDialog open={cancelId !== null} title="Batalkan plotting ini?" confirmLabel="Batalkan plotting" tone="danger" busy={pending} onClose={() => setCancelId(null)}
        reason={{ label: 'Alasan', required: true, placeholder: 'Mis. bin terhalang pallet rusak' }}
        onConfirm={async reason => { const pid = cancelId!; setCancelId(null); if (await run(() => plottingController.cancel(pid, reason), 'Plotting dibatalkan') !== null) reload(); }}>
        <p>Rencana ini dibatalkan dan jumlahnya kembali perlu di-plot. Riwayatnya tetap tersimpan.</p>
      </ConfirmDialog>
    </>
  );
}

function Proposal({ line, sug, focus, onFocus, canPlot, busy, onAccept, onExclude, onManual }: {
  line: PlotSourceLine; sug: PlotSuggestion | undefined; focus: boolean; onFocus: () => void; canPlot: boolean; busy: boolean;
  onAccept: () => void; onExclude: () => void; onManual: () => void;
}) {
  const navigate = useNavigate();
  const q = line.target === 'quarantine';
  const bins = sug?.bins ?? [];
  const plotted = round3(bins.reduce((a, b) => a + b.amount, 0));
  return (
    <ProposalShell icon={q ? 'gpp_bad' : line.target === 'staging' ? 'factory' : line.target === 'return' ? 'undo' : 'move_to_inbox'} tone={q ? 'quarantine' : undefined}
      title={<><span className="code">{line.itemCode}</span> {line.itemName}</>}
      sub={<>Batch <span className="code">{line.batchCode}</span> · {line.targetLabel}</>}
      quantity={line.open} unit={line.unitCode} rules={sug?.rules} focus={focus} onFocus={onFocus}
      why={bins.length > 1 ? `Tidak ada satu bin yang cukup untuk ${fmtQty(line.open, line.unitCode)}, jadi dibagi sesuai urutan bin.` : bins.length ? `${bins[0].binCode} adalah bin pertama dengan ruang menurut urutan bin.` : undefined}
      footer={canPlot && <>
        <Btn variant="ghost" icon="tune" onClick={onManual}>Atur sendiri</Btn>
        <Btn variant="danger" icon="close" onClick={onExclude} disabled={!bins.length}>Usulkan bin lain</Btn>
        <Btn variant="primary" icon="check" loading={busy} onClick={onAccept} disabled={!bins.length}>Terima usulan</Btn>
      </>}>
      {bins.length > 0 && (
        <DataTable<PlotSuggestion['bins'][number]> rows={bins} rowKey={b => b.binId} label="Bin yang diusulkan"
          columns={[
            { key: 'binCode', header: 'Bin', width: 120, render: b => <><strong className="code">{b.binCode}</strong> <span className="meta">{b.warehouseCode}</span></> },
            { key: 'amount', header: 'Taruh di sini', width: 120, align: 'end', render: b => <strong>{fmtQty(b.amount, line.unitCode)}</strong> },
            { key: 'room', header: 'Ruang di bin (untuk item ini)', width: 260, sortable: false, render: b => <RoomBar maximum={b.maximum} roomBefore={b.roomBefore} amount={b.amount} unit={line.unitCode} /> },
          ]} />
      )}
      {sug?.warnings.map(w => <Alert key={w} tone="warning" title={w} />)}
      {sug && sug.unplotted > 0 && (
        <Alert tone="error" title={`Tidak ada bin dengan ruang untuk ${fmtQty(sug.unplotted, line.unitCode)}`}
          actions={<Btn size="sm" icon="bookmark" onClick={() => navigate('/inventory/designations')}>Designasi bin</Btn>}>
          {plotted > 0 ? `Menerima usulan mem-plot ${fmtQty(plotted, line.unitCode)} sekarang; sisanya menunggu bin dengan ruang.` : 'Designasikan bin untuk item ini, atau atur sendiri ke bin lain.'}
        </Alert>
      )}
    </ProposalShell>
  );
}

/** Choose bins by hand, with an amount each. Only bins that can take the item are offered, with the room left. */
function ChooseBinsDialog({ line, options, prefill, busy, onClose, onSubmit }: {
  line: PlotSourceLine; options: BinOption[]; prefill?: PlotSuggestion; busy: boolean; onClose: () => void; onSubmit: (rows: Array<{ binId: number; amount: number }>) => void;
}) {
  return (
    <ChooseRowsDialog title={`Pilih bin untuk ${line.itemCode} · ${line.batchCode}`} optionHeader="Bin" quantity={line.open} unit={line.unitCode} busy={busy} submitVerb="Plot"
      intro={`Hanya bin yang boleh menerima item ini (${line.targetLabel.toLowerCase()}). Ketik di sel Bin untuk mencari. WisBar tetap mengecek ruang saat disimpan.`}
      options={options.map(o => ({ key: o.binId, label: `${o.binCode} · ${o.warehouseCode}`, max: o.room,
        description: o.room === null ? `tanpa batas · stok ${fmtQty(o.stock)}` : `ruang ${fmtQty(o.room, line.unitCode)}${o.maximum !== null ? ` dari ${fmtQty(o.maximum, line.unitCode)}` : ''}` }))}
      prefill={(prefill?.bins ?? []).map(b => ({ key: b.binId, amount: b.amount }))}
      onClose={onClose} onSubmit={rows => onSubmit(rows.map(r => ({ binId: r.key, amount: r.amount })))}>
      {line.target === 'quarantine' && <Tag hue="danger" icon="block">Barang ditolak masuk bin karantina</Tag>}
    </ChooseRowsDialog>
  );
}

import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Alert } from 'enterract';
import { DataTable } from '@/views/components/ListGrid';
import { Card, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Num } from '@/views/components/fields';
import { ScanField, ScanStep } from '@/views/components/flow';
import { Attachments, LockBar, SignOffHistory, SignPanel } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { stockMovementController, type MoveView, type StockMovementFull } from '@/controllers/movement/StockMovementController';
import { inventoryController, type StockRow } from '@/controllers/inventory/InventoryController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { fmtQty } from '@/utils/format';
import dp from '@/views/components/documents.module.css';

export function StockMovementPage() {
  const { id } = useParams();
  const { data, error, reload } = useQuery(async () => ({ full: await stockMovementController.get(id), stock: await inventoryController.stock(), c: await catalogController.load() }), [id]);
  return <Loaded data={data} error={error}>{d => <StockMovementDocument full={d.full} stock={d.stock} c={d.c} reload={reload} />}</Loaded>;
}

function StockMovementDocument({ full, stock, c, reload }: { full: StockMovementFull; stock: StockRow[]; c: Catalog; reload: () => void }) {
  const navigate = useNavigate();
  const { can } = useSession();
  const { run } = useCommand();
  const m = full.movement;
  const signed = m.status !== 'unsigned';
  return (
    <>
      <PageHeader title={m.documentNumber} crumbs={[{ label: 'Pergerakan stok' }, { label: 'Pindah bin', to: href.stockMovements() }, { label: m.documentNumber }]}
        badges={<DocStatus status={m.status} deleted={m.isDeleted} />} subtitle={`Pindah bin · dibuat oleh ${full.meta.createdByName}`}
        actions={m.status === 'signed' && can('stock_reversal.manage') && <Btn icon="undo" onClick={() => navigate(href.stockReversalOf(m.id))}>Buat stock reversal</Btn>} />
      {signed && <LockBar signed={full.meta.signed} reversed={m.status === 'reversed'} extra={<span>Stok bin sudah dipindahkan.</span>} />}
      <div className="stack">
        {full.canEdit && <MoveScanner full={full} stock={stock} c={c} onAdded={reload} />}
        <Card title="Pindahan" note={`${full.moves.length} pindahan · tiap pindahan = keluar dari bin asal + masuk ke bin tujuan`} flush>
          <DataTable<MoveView> rows={full.moves} rowKey={mv => mv.outLineId} label="Pindahan" emptyText="Belum ada pindahan."
            columns={[
              { key: 'batchCode', header: 'Batch', width: 120, code: true },
              { key: 'itemCode', header: 'Item', width: 220, value: mv => `${mv.itemCode} ${mv.itemName}` },
              { key: 'warehouseCode', header: 'Gudang', width: 90 },
              { key: 'fromBinCode', header: 'Dari bin', width: 100, render: mv => <strong className="code">{mv.fromBinCode}</strong> },
              { key: 'toBinCode', header: 'Ke bin', width: 100, render: mv => <strong className="code">{mv.toBinCode}</strong> },
              { key: 'amount', header: 'Jumlah', width: 110, align: 'end', value: mv => fmtQty(mv.amount, mv.unitCode) },
              { key: 'palletCount', header: 'Pallet', width: 80, align: 'end' },
              { key: 'movedByName', header: 'Oleh', width: 150 },
              { key: 'act', header: '', width: 60, sortable: false, render: mv => full.canEdit && (
                <Btn size="sm" variant="ghost" icon="delete" title="Hapus pindahan" onClick={async () => { if (await run(() => stockMovementController.removeMove(m.id, mv.outLineId), 'Pindahan dihapus') !== null) reload(); }} />
              ) },
            ]} />
        </Card>
        <SignPanel meta={full.meta} blockers={full.moves.length ? [] : ['Belum ada pindahan.']} onDone={reload} onDeleted={() => navigate(href.stockMovements())} what="pindah bin" />
        <SignOffHistory signOffs={full.meta.signOffs} />
        <Attachments meta={full.meta} onDone={reload} />
      </div>
    </>
  );
}

/** One move in fixed steps: 1. item label, 2. from bin, 3. to bin, 4. amount. */
function MoveScanner({ full, stock, c, onAdded }: { full: StockMovementFull; stock: StockRow[]; c: Catalog; onAdded: () => void }) {
  const { run, pending } = useCommand();
  const [label, setLabel] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [amount, setAmount] = useState<number | null>(null);
  const [pallets, setPallets] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const step = !label ? 1 : !from ? 2 : !to ? 3 : 4;
  const parsed = label ? BarcodeManager.parseBoxLabel(label) : null;
  const rowsOfLabel = useMemo(() => (parsed ? stock.filter(r => BarcodeManager.labelMatches(parsed, r.itemCode, r.batchCode) && r.available > 0) : []), [parsed, stock]);
  const source = rowsOfLabel.find(r => from && BarcodeManager.sameBin(from, r.binCode));
  const reset = () => { setLabel(null); setFrom(null); setTo(null); setAmount(null); setPallets(null); setProblem(null); };

  const onScan = (code: string) => {
    setProblem(null);
    if (step === 1) {
      const l = BarcodeManager.parseBoxLabel(code);
      if (!l || !stock.some(r => BarcodeManager.labelMatches(l, r.itemCode, r.batchCode))) { setProblem(`${code} bukan label item yang ada stoknya di lokasi ini.`); return; }
      setLabel(code);
    } else if (step === 2) {
      if (!rowsOfLabel.some(r => BarcodeManager.sameBin(code, r.binCode))) { setProblem(`Batch ini tidak ada di bin ${code}.`); return; }
      setFrom(code);
    } else if (step === 3) {
      if (BarcodeManager.sameBin(code, from!)) { setProblem('Bin tujuan sama dengan bin asal.'); return; }
      setTo(code);
    }
  };
  const add = async () => {
    if (await run(() => stockMovementController.addMove(full.movement.id, { label, fromBinCode: from, toBinCode: to, amount, palletCount: pallets }), `${fmtQty(amount)} dipindah ${from} → ${to}`) !== null) { reset(); onAdded(); }
  };
  const demo = step === 1 ? [...new Map(stock.filter(r => r.available > 0 && r.warehouseType === 'main').map(r => [r.batchCode, r])).values()].slice(0, 5).map(r => ({ label: r.batchCode, code: `${r.itemCode}|${r.batchCode}` }))
    : step === 2 ? rowsOfLabel.slice(0, 5).map(r => ({ label: r.binCode, code: r.binCode }))
    : step === 3 && source ? c.binsOf(source.warehouseId).filter(b => b.active && b.code !== source.binCode).slice(0, 6).map(b => ({ label: b.code, code: b.code }))
    : [];
  const placeholder = ['', 'Scan label item', 'Scan bin asal', 'Scan bin tujuan'][step] ?? '';
  return (
    <Card title="Pindahkan" note="Langkah tetap: 1. label item, 2. bin asal, 3. bin tujuan, 4. jumlah">
      <div className={dp.countLayout}>
        <div className="stack">
          <div className="stack-sm" style={{ gap: 0 }}>
            <ScanStep n={1} state={label ? 'done' : 'now'} label="Label item" value={parsed?.batchCode} />
            <ScanStep n={2} state={from ? 'done' : step === 2 ? 'now' : 'todo'} label="Bin asal" value={from ?? undefined} />
            <ScanStep n={3} state={to ? 'done' : step === 3 ? 'now' : 'todo'} label="Bin tujuan" value={to ?? undefined} />
            <ScanStep n={4} state={step === 4 ? 'now' : 'todo'} label="Jumlah" />
          </div>
          {step < 4 && <ScanField autoFocus placeholder={placeholder} invalid={!!problem} onScan={onScan} demo={demo} />}
          {problem && <Alert tone="error" title={problem} />}
          {step === 4 && (
            <div className="row" style={{ alignItems: 'flex-end' }}>
              <div className="grow"><Num label="Langkah 4: jumlah" required autoFocus value={amount} min={0} suffix={source?.unitCode} onChange={setAmount}
                helpText={source ? `Tersedia di ${source.binCode}: ${fmtQty(source.available, source.unitCode)}` : undefined} onKeyDown={e => { if (e.key === 'Enter') add(); }} /></div>
              <div style={{ width: 140 }}><Num label="Pallet" precision={0} value={pallets} onChange={setPallets} /></div>
            </div>
          )}
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            {(label || from) && <Btn variant="ghost" icon="restart_alt" onClick={reset}>Scan ulang</Btn>}
            <Btn variant="primary" icon="swap_horiz" loading={pending} disabled={step < 4 || !(amount && amount > 0)} onClick={add}>Pindahkan</Btn>
          </div>
        </div>
        <div>
          <h3 style={{ marginBottom: 8 }}>{parsed ? `Stok ${parsed.batchCode}` : 'Pilih barang'}</h3>
          {parsed ? (
            <DataTable<StockRow> rows={rowsOfLabel} rowKey={r => r.inventoryId} label={`Stok ${parsed.batchCode}`}
              columns={[
                { key: 'binCode', header: 'Bin', width: 100, render: r => (source?.inventoryId === r.inventoryId ? <strong className="code">{r.binCode} ✓</strong> : <span className="code">{r.binCode}</span>) },
                { key: 'warehouseCode', header: 'Gudang', width: 100 },
                { key: 'available', header: 'Tersedia', width: 120, align: 'end', value: r => fmtQty(r.available, r.unitCode) },
              ]} />
          ) : <span className="meta">Scan label item yang akan dipindah. Bin tujuan harus di gudang yang sama, aktif, dan (bila didesignasi) untuk item ini.</span>}
        </div>
      </div>
    </Card>
  );
}

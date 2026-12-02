import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Drawer } from 'enterract';
import { DataTable } from '@/views/components/ListGrid';
import { AppLink } from '@/views/components/AppLink';
import { Search } from '@/views/components/fields';
import { Card, EmptyState, PageHeader, Segmented } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice } from '@/views/components/fields';
import { MapLegend, WarehouseMap, type MapLayer } from '@/views/components/WarehouseMap';
import ms from '@/views/components/map.module.css';
import { HeadGrid } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { inventoryController, type BinView } from '@/controllers/inventory/InventoryController';
import { catalogController, type Catalog } from '@/controllers/reference/CatalogController';
import { fmtDate, fmtQty } from '@/utils/format';
import { DesignateDialog } from './DesignateDialog';

export function WarehouseMapPage() {
  const [params, setParams] = useSearchParams();
  const whs = useQuery(async () => ({ list: await inventoryController.warehouses(), c: await catalogController.load() }));
  const warehouseId = Number(params.get('warehouse')) || whs.data?.list[0]?.id || 0;
  const binCode = params.get('bin');
  const { data, error, reload } = useQuery(() => (warehouseId ? inventoryController.map(warehouseId) : Promise.resolve([] as BinView[])), [warehouseId]);
  const [layer, setLayer] = useState<MapLayer>('fill');
  const [q, setQ] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = data?.find(b => b.id === selectedId) ?? (binCode ? data?.find(b => b.code.toLowerCase() === binCode.toLowerCase()) : undefined) ?? null;
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || !data) return null;
    return new Set(data.filter(b => b.code.toLowerCase().includes(t) || b.itemCodes.some(x => x.toLowerCase().includes(t)) || b.rows.some(r => r.batchCode.toLowerCase().includes(t) || r.itemName.toLowerCase().includes(t))).map(b => b.id));
  }, [q, data]);

  return (
    <>
      <PageHeader title="Peta gudang" crumbs={[{ label: 'Inventori' }, { label: 'Peta gudang' }]}
        subtitle="Hall → kolom → posisi, seperti staf berjalan di gudang. Klik bin untuk melihat stok, designasi dan rencana." />
      <Loaded data={whs.data} error={whs.error}>{w => (
        <>
          <div className={ms.toolbar}>
            <div style={{ width: 280 }}><Choice<number> label="Gudang" options={w.list.map(x => ({ key: x.id, label: `${x.code} · ${x.name}`, description: `${x.binCount} bin` }))} value={warehouseId || null}
              onChange={v => { if (v) { setSelectedId(null); setParams({ warehouse: String(v) }, { replace: true }); } }} /></div>
            <Segmented<MapLayer> label="Lapisan" value={layer} onChange={setLayer} options={[
              { key: 'fill', label: 'Keterisian' }, { key: 'type', label: 'Jenis bin' }, { key: 'expiry', label: 'Kedaluwarsa' }, { key: 'activity', label: 'Rencana' },
            ]} />
            <div style={{ width: 260 }}><Search label="Cari bin, item atau batch" hideLabel placeholder="Cari bin, item atau batch" value={q} onChange={v => setQ(v ?? '')} /></div>
          </div>
          <Loaded data={data} error={error}>{bins => (
            <div className="stack">
              <MapLegend layer={layer} bins={bins} />
              {bins.length ? <WarehouseMap bins={bins} layer={layer} selectedId={selected?.id} matches={matches} onSelect={b => setSelectedId(b.id)} /> : <Card><EmptyState icon="grid_view" title="Gudang ini belum punya bin" /></Card>}
            </div>
          )}</Loaded>
          {selected && <BinDrawer bin={selected} c={w.c} onClose={() => { setSelectedId(null); if (binCode) setParams({ warehouse: String(warehouseId) }, { replace: true }); }} reload={reload} />}
        </>
      )}</Loaded>
    </>
  );
}

function BinDrawer({ bin, c, onClose, reload }: { bin: BinView; c: Catalog; onClose: () => void; reload: () => void }) {
  const { can } = useSession();
  const { run, pending } = useCommand();
  const [designate, setDesignate] = useState(false);
  return (
    <Drawer open onClose={onClose} title={<span className="code">{bin.code}</span>} size="md"
      footer={can('master_data.manage') && <Btn loading={pending} icon={bin.isActive ? 'block' : 'check'}
        onClick={async () => { if (await run(() => inventoryController.setBinActive(bin.id, !bin.isActive), bin.isActive ? 'Bin dinonaktifkan' : 'Bin diaktifkan') !== null) reload(); }}>{bin.isActive ? 'Nonaktifkan bin' : 'Aktifkan bin'}</Btn>}>
      <div className={ms.drawerSection}>
        <HeadGrid items={[
          { label: 'Jenis', value: <StatusTag kind="bin" value={bin.type} /> }, { label: 'Status', value: <StatusTag kind="active" value={bin.isActive} /> },
          { label: 'Stok', value: bin.stockTotal ? fmtQty(bin.stockTotal, bin.unitCode) : 'Kosong' }, { label: 'Pallet', value: `${bin.pallets} dari ${bin.maximumPalletAmount}` },
          { label: 'Urutan isi', value: bin.sortSequence }, { label: 'Posisi', value: bin.hall ? `Hall ${bin.hall} · kolom ${bin.column} · posisi ${bin.position}` : '—' },
        ]} />
        {bin.percent !== null && <div className={ms.bigBar}><span style={{ width: `${Math.min(100, bin.percent)}%`, background: bin.percent > 100 ? 'var(--danger-solid)' : bin.percent >= 80 ? 'var(--warning-solid)' : 'var(--success-solid)' }} /></div>}
      </div>
      <div className={ms.drawerSection}>
        <h3>Designasi</h3>
        {bin.designations.length ? (
          <DataTable<BinView['designations'][number]> rows={bin.designations} rowKey={d => d.id} label="Designasi"
            columns={[
              { key: 'itemCode', header: 'Item', width: 180, value: d => `${d.itemCode} ${d.itemName}` },
              { key: 'maximumAmount', header: 'Maks', width: 90, align: 'end', value: d => fmtQty(d.maximumAmount, d.unitCode) },
              { key: 'room', header: 'Ruang', width: 80, align: 'end', value: d => fmtQty(d.room) },
              { key: 'validFrom', header: 'Sejak', width: 100, value: d => fmtDate(d.validFrom) },
              { key: 'act', header: '', width: 50, sortable: false, render: d => can('bin_designation.manage') && (
                <Btn size="sm" variant="ghost" icon="close" title="Akhiri designasi" onClick={async () => { if (await run(() => inventoryController.endDesignation(d.id), 'Designasi diakhiri') !== null) reload(); }} />
              ) },
            ]} />
        ) : <p className="meta">Tanpa designasi: bin menerima item apa saja tanpa batas.</p>}
        {can('bin_designation.manage') && <div style={{ marginTop: 8 }}><Btn size="sm" icon="bookmark" onClick={() => setDesignate(true)}>Tambah designasi</Btn></div>}
      </div>
      <div className={ms.drawerSection}>
        <h3>Stok</h3>
        <DataTable<BinView['rows'][number]> rows={bin.rows} rowKey={r => r.inventoryId} label="Stok di bin" emptyText="Bin kosong."
          columns={[
            { key: 'batchCode', header: 'Batch', width: 170, render: r => <><AppLink code to={href.stock(r.batchCode)}>{r.batchCode}</AppLink> <span className="meta">{r.itemName}</span></> },
            { key: 'amount', header: 'Jumlah', width: 100, align: 'end', value: r => fmtQty(r.amount, r.unitCode) },
            { key: 'reserved', header: 'Dicadangkan', width: 100, align: 'end', value: r => (r.reserved ? fmtQty(r.reserved) : null) },
            { key: 'expiryDate', header: 'Kedaluwarsa', width: 170, render: r => <span className="row" style={{ gap: 6 }}>{fmtDate(r.expiryDate)}{r.expiry && r.expiry !== 'ok' && <StatusTag kind="expiry" value={r.expiry} />}</span> },
          ]} />
        {(bin.plannedIn > 0 || bin.reserved > 0) && <p className="meta" style={{ marginTop: 8 }}>Direncanakan masuk {fmtQty(bin.plannedIn)} · dicadangkan keluar {fmtQty(bin.reserved)}</p>}
      </div>
      {designate && <DesignateDialog c={c} binId={bin.id} onClose={() => setDesignate(false)} onDone={() => { setDesignate(false); reload(); }} />}
    </Drawer>
  );
}

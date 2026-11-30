import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { Checkbox } from 'enterract';
import { Filters, PageHeader } from '@/views/components/layout';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice, Search } from '@/views/components/fields';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { inventoryController, type StockRow } from '@/controllers/inventory/InventoryController';
import { fmtDate, fmtQty, sum } from '@/utils/format';

export function StockPage() {
  const [params] = useSearchParams();
  const { data, error } = useQuery(() => inventoryController.stock());
  const [q, setQ] = useState(params.get('q') ?? '');
  const [warehouse, setWarehouse] = useState<string | null>(null);
  const [expiringOnly, setExpiringOnly] = useState(params.get('expiry') === '1');
  const rows = useMemo(() => (data ?? []).filter(r => {
    const t = q.trim().toLowerCase();
    if (t && ![r.binCode, r.batchCode, r.itemCode, r.itemName, r.brandName].some(x => x.toLowerCase().includes(t))) return false;
    if (warehouse && r.warehouseCode !== warehouse) return false;
    if (expiringOnly && r.expiry !== 'near' && r.expiry !== 'expired') return false;
    return true;
  }), [data, q, warehouse, expiringOnly]);
  const whs = [...new Set((data ?? []).map(r => r.warehouseCode))];
  return (
    <>
      <PageHeader title="Stok per bin dan batch" crumbs={[{ label: 'Inventori' }, { label: 'Stok' }]}
        subtitle="Stok tercatat di setiap bin (warehouse_bin_inventories). Tersedia = stok − dicadangkan untuk picking." />
      <Filters>
        <div style={{ width: 280 }}><Search placeholder="Bin, batch, item atau brand" value={q} onChange={v => setQ(v ?? '')} /></div>
        <div style={{ width: 200 }}><Choice<string> label="Gudang" clearable options={whs.map(w => ({ key: w, label: w }))} value={warehouse} onChange={setWarehouse} /></div>
        <Checkbox label="Hanya hampir/sudah kedaluwarsa" value={expiringOnly} onChange={v => setExpiringOnly(!!v)} />
      </Filters>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<StockRow> rows={rows} rowKey={r => r.inventoryId} label="Stok" emptyText="Tidak ada stok yang cocok."
          toolbar={<span className="meta">{rows.length} baris · {fmtQty(sum(rows, r => r.amount))} total</span>}
          columns={[
            { key: 'warehouseCode', header: 'Gudang', width: 100 },
            { key: 'binCode', header: 'Bin', width: 100, render: r => <AppLink code to={href.map(r.warehouseId, r.binCode)}>{r.binCode}</AppLink> },
            { key: 'batchCode', header: 'Batch', width: 130, code: true },
            { key: 'itemCode', header: 'Item', width: 240, render: r => <><span className="code">{r.itemCode}</span> {r.itemName}</> },
            { key: 'brandName', header: 'Brand', width: 130 },
            { key: 'amount', header: 'Stok', width: 110, align: 'end', render: r => fmtQty(r.amount, r.unitCode) },
            { key: 'reserved', header: 'Dicadangkan', width: 110, align: 'end', render: r => (r.reserved ? fmtQty(r.reserved) : '—') },
            { key: 'available', header: 'Tersedia', width: 110, align: 'end', render: r => <strong>{fmtQty(r.available, r.unitCode)}</strong> },
            { key: 'plannedIn', header: 'Rencana masuk', width: 120, align: 'end', render: r => (r.plannedIn ? fmtQty(r.plannedIn) : '—') },
            { key: 'pallets', header: 'Pallet', width: 80, align: 'end' },
            { key: 'expiryDate', header: 'Kedaluwarsa', width: 200, render: r => <span className="row" style={{ gap: 6 }}>{fmtDate(r.expiryDate)}{r.expiry && r.expiry !== 'ok' && <StatusTag kind="expiry" value={r.expiry} />}</span> },
            { key: 'qualityStatus', header: 'Kualitas', width: 120, render: r => <StatusTag kind="quality" value={r.qualityStatus} /> },
            { key: 'filledAt', header: 'Masuk bin', width: 110, render: r => fmtDate(r.filledAt) },
          ]} />
      )}</Loaded>
    </>
  );
}

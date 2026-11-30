import { useState } from 'react';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { inventoryController } from '@/controllers/inventory/InventoryController';
import { catalogController } from '@/controllers/reference/CatalogController';
import { fmtDate, fmtQty, naturalCompare } from '@/utils/format';
import { DesignateDialog } from './DesignateDialog';

interface Row { id: number; binId: number; binCode: string; warehouseId: number; warehouseCode: string; itemCode: string; itemName: string; maximumAmount: number; stock: number; room: number | null; unitCode: string; validFrom: string | null }

export function DesignationsPage() {
  const { can } = useSession();
  const { run } = useCommand();
  const [adding, setAdding] = useState(false);
  const { data, error, reload } = useQuery(async () => {
    const [c, whs] = await Promise.all([catalogController.load(), inventoryController.warehouses()]);
    const rows: Row[] = [];
    const bins: Array<{ key: number; label: string }> = [];
    for (const w of whs) {
      for (const b of await inventoryController.map(w.id)) {
        if (b.isActive && (b.type === 'storage' || b.type === 'staging')) bins.push({ key: b.id, label: `${b.code} · ${w.code}` });
        for (const d of b.designations) {
          rows.push({ id: d.id, binId: b.id, binCode: b.code, warehouseId: w.id, warehouseCode: w.code, itemCode: d.itemCode, itemName: d.itemName, maximumAmount: d.maximumAmount,
            stock: b.rows.filter(r => r.itemCode === d.itemCode).reduce((a, r) => a + r.amount, 0), room: d.room, unitCode: d.unitCode, validFrom: d.validFrom });
        }
      }
    }
    return { c, rows: rows.sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode) || naturalCompare(a.binCode, b.binCode)), bins };
  });
  return (
    <>
      <PageHeader title="Designasi bin" crumbs={[{ label: 'Inventori' }, { label: 'Designasi bin' }]}
        subtitle="Item yang boleh masuk tiap bin dan maksimumnya. Plotting hanya memakai bin yang didesignasi bila item punya designasi; ruang = maksimum − stok − rencana masuk."
        actions={can('bin_designation.manage') && <Btn variant="primary" icon="bookmark" onClick={() => setAdding(true)}>Designasi baru</Btn>} />
      <Loaded data={data} error={error}>{d => (
        <>
          <ListGrid<Row> rows={d.rows} rowKey={r => r.id} label="Designasi bin" emptyText="Belum ada designasi."
            columns={[
              { key: 'warehouseCode', header: 'Gudang', width: 100 },
              { key: 'binCode', header: 'Bin', width: 110, render: r => <AppLink code to={href.map(r.warehouseId, r.binCode)}>{r.binCode}</AppLink> },
              { key: 'itemCode', header: 'Item', width: 260, render: r => <><span className="code">{r.itemCode}</span> {r.itemName}</> },
              { key: 'maximumAmount', header: 'Maksimum', width: 120, align: 'end', render: r => fmtQty(r.maximumAmount, r.unitCode) },
              { key: 'stock', header: 'Stok', width: 110, align: 'end', render: r => fmtQty(r.stock, r.unitCode) },
              { key: 'room', header: 'Ruang', width: 110, align: 'end', render: r => (r.room === null ? '—' : <strong>{fmtQty(r.room, r.unitCode)}</strong>) },
              { key: 'validFrom', header: 'Berlaku mulai', width: 120, render: r => fmtDate(r.validFrom) },
              { key: 'act', header: '', width: 130, sortable: false, render: r => can('bin_designation.manage') && (
                <Btn size="sm" variant="ghost" icon="close" onClick={async () => { if (await run(() => inventoryController.endDesignation(r.id), 'Designasi diakhiri') !== null) reload(); }}>Akhiri</Btn>
              ) },
            ]} />
          {adding && <DesignateDialog c={d.c} binOptions={d.bins} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

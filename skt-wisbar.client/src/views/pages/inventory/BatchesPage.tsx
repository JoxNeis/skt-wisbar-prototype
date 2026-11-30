import { useMemo, useState } from 'react';

import { Filters, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice, ConfirmDialog, Search } from '@/views/components/fields';
import { ListGrid } from '@/views/components/ListGrid';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { inventoryController, type BatchRow } from '@/controllers/inventory/InventoryController';
import { QUALITY_STATUSES, type QualityStatus } from '@/models/enums';
import { statusLook } from '@/views/components/status';
import { fmtDate, fmtQty } from '@/utils/format';

export function BatchesPage() {
  const { can } = useSession();
  const { run, pending } = useCommand();
  const { data, error, reload } = useQuery(() => inventoryController.batches());
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<{ batch: BatchRow; status: QualityStatus } | null>(null);
  const rows = useMemo(() => (data ?? []).filter(b => !q.trim() || [b.batchCode, b.itemCode, b.itemName, b.originName].some(x => x.toLowerCase().includes(q.trim().toLowerCase()))), [data, q]);
  return (
    <>
      <PageHeader title="Batch" crumbs={[{ label: 'Inventori' }, { label: 'Batch' }]}
        subtitle="Setiap batch dengan kedaluwarsa dan status kualitasnya. On hold menahan batch di semua bin; rejected tidak pernah bisa dipakai." />
      <Filters><div style={{ width: 300 }}><Search placeholder="Batch, item atau asal" value={q} onChange={v => setQ(v ?? '')} /></div></Filters>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<BatchRow> rows={rows} rowKey={r => r.id} label="Batch"
          columns={[
            { key: 'batchCode', header: 'Batch', width: 140, code: true, frozen: true },
            { key: 'itemCode', header: 'Item', width: 240, render: r => <><span className="code">{r.itemCode}</span> {r.itemName}</> },
            { key: 'originName', header: 'Asal', width: 220 },
            { key: 'productionDate', header: 'Produksi', width: 110, render: r => fmtDate(r.productionDate) },
            { key: 'expiryDate', header: 'Kedaluwarsa', width: 110, render: r => fmtDate(r.expiryDate) },
            { key: 'qualityStatus', header: 'Kualitas', width: 130, render: r => <StatusTag kind="quality" value={r.qualityStatus} /> },
            { key: 'stock', header: 'Stok', width: 110, align: 'end', render: r => (r.stock ? fmtQty(r.stock, r.unitCode) : '—') },
            { key: 'bins', header: 'Bin', width: 180, value: r => r.bins.join(', '), code: true },
            { key: 'act', header: '', width: 140, sortable: false, render: r => can('batch.quality') && <Btn size="sm" variant="ghost" icon="rule" onClick={() => setEdit({ batch: r, status: r.qualityStatus })}>Ubah kualitas</Btn> },
          ]} />
      )}</Loaded>
      <ConfirmDialog open={!!edit} title={`Status kualitas ${edit?.batch.batchCode ?? ''}`} confirmLabel="Simpan" busy={pending} onClose={() => setEdit(null)}
        onConfirm={async () => { const e = edit!; setEdit(null); if (await run(() => inventoryController.setQuality(e.batch.id, e.status), 'Status kualitas disimpan') !== null) reload(); }}>
        {edit && <Choice<QualityStatus> label="Status" value={edit.status} onChange={v => v && setEdit({ ...edit, status: v })} options={QUALITY_STATUSES.map(s => ({ key: s, label: statusLook('quality', s).label }))} />}
      </ConfirmDialog>
    </>
  );
}

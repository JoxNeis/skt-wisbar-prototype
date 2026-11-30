import { useNavigate, useParams } from 'react-router';
import { Card, PageHeader } from '@/views/components/layout';
import { DataTable } from '@/views/components/ListGrid';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Attachments, HeadGrid, LockBar, SignOffHistory, SignPanel } from '@/views/components/DocumentParts';
import { useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { stockReversalController, type ReversalLineView } from '@/controllers/movement/StockReversalController';
import { fmtQty } from '@/utils/format';

export function StockReversalPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data, error, reload } = useQuery(() => stockReversalController.get(id), [id]);
  return (
    <Loaded data={data} error={error}>{r => (
      <>
        <PageHeader title={r.documentNumber} crumbs={[{ label: 'Pergerakan stok' }, { label: 'Stock reversal', to: href.stockReversals() }, { label: r.documentNumber }]}
          badges={<DocStatus status={r.status} deleted={r.meta.isDeleted} />} subtitle={`Membatalkan ${r.originalType} ${r.originalNumber}`}
          actions={<Btn icon="description" onClick={() => navigate(href.document(r.originalId))}>Buka {r.originalNumber}</Btn>} />
        {r.status !== 'unsigned' && <LockBar signed={r.meta.signed} />}
        <div className="stack">
          <Card title="Dokumen asli">
            <HeadGrid items={[
              { label: 'Dokumen', value: <span className="code">{r.originalNumber}</span> }, { label: 'Jenis', value: r.originalType },
              { label: 'Status', value: <DocStatus status={r.originalStatus} /> }, { label: 'Alasan', value: r.reversal.remarks ?? '—' },
            ]} />
          </Card>
          <Card title="Baris kebalikan" note="Masuk menjadi keluar dan sebaliknya" flush>
            <DataTable<ReversalLineView> rows={r.lines} rowKey={l => l.id} label="Baris kebalikan"
              columns={[
                { key: 'type', header: 'Arah', width: 110, render: l => <StatusTag kind="movement" value={l.type} /> },
                { key: 'binCode', header: 'Bin', width: 130, render: l => <><strong className="code">{l.binCode}</strong> <span className="meta">{l.warehouseCode}</span></> },
                { key: 'batchCode', header: 'Batch', width: 130, code: true },
                { key: 'itemName', header: 'Item', width: 200 },
                { key: 'amount', header: 'Jumlah', width: 120, align: 'end', value: l => fmtQty(l.amount, l.unitCode) },
                { key: 'palletCount', header: 'Pallet', width: 80, align: 'end' },
              ]} />
          </Card>
          <SignPanel meta={r.meta} onDone={reload} onDeleted={() => navigate(href.stockReversals())} what="stock reversal" />
          <SignOffHistory signOffs={r.meta.signOffs} />
          <Attachments meta={r.meta} onDone={reload} />
        </div>
      </>
    )}</Loaded>
  );
}

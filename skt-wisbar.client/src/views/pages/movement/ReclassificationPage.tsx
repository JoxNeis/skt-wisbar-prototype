import { useNavigate, useParams } from 'react-router';
import { Card, PageHeader } from '@/views/components/layout';
import { DataTable } from '@/views/components/ListGrid';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Attachments, LockBar, SignOffHistory, SignPanel } from '@/views/components/DocumentParts';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { itemReclassificationController, type ReclassSide } from '@/controllers/movement/ItemReclassificationController';
import { fmtQty } from '@/utils/format';

export function ReclassificationPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { can } = useSession();
  const { data, error, reload } = useQuery(() => itemReclassificationController.get(id), [id]);
  return (
    <Loaded data={data} error={error}>{r => (
      <>
        <PageHeader title={r.documentNumber} crumbs={[{ label: 'Pergerakan stok' }, { label: 'Reklasifikasi item', to: href.reclassifications() }, { label: r.documentNumber }]}
          badges={<DocStatus status={r.status} deleted={r.meta.isDeleted} />} subtitle={r.remarks ?? `Dibuat oleh ${r.createdByName}`}
          actions={r.status === 'signed' && can('stock_reversal.manage') && <Btn icon="undo" onClick={() => navigate(href.stockReversalOf(r.id))}>Buat stock reversal</Btn>} />
        {r.status !== 'unsigned' && <LockBar signed={r.meta.signed} reversed={r.status === 'reversed'} />}
        <div className="stack">
          <Card title="Perubahan" flush>
            <DataTable<ReclassSide & { type: 'out' | 'in' }> rows={[...(r.out ? [{ ...r.out, type: 'out' as const }] : []), ...(r.in ? [{ ...r.in, type: 'in' as const }] : [])]} rowKey={x => x.type} label="Perubahan"
              columns={[
                { key: 'type', header: 'Arah', width: 110, render: x => <StatusTag kind="movement" value={x.type} /> },
                { key: 'binCode', header: 'Bin', width: 130, render: x => <><strong className="code">{x.binCode}</strong> <span className="meta">{x.warehouseCode}</span></> },
                { key: 'itemCode', header: 'Item', width: 240, value: x => `${x.itemCode} ${x.itemName}` },
                { key: 'batchCode', header: 'Batch', width: 130, code: true },
                { key: 'amount', header: 'Jumlah', width: 120, align: 'end', value: x => fmtQty(x.amount, x.unitCode) },
              ]} />
          </Card>
          <SignPanel meta={r.meta} onDone={reload} onDeleted={() => navigate(href.reclassifications())} what="reklasifikasi" />
          <SignOffHistory signOffs={r.meta.signOffs} />
          <Attachments meta={r.meta} onDone={reload} />
        </div>
      </>
    )}</Loaded>
  );
}

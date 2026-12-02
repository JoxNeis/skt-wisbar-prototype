import { useNavigate } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { stockReversalController, type StockReversalRow } from '@/controllers/movement/StockReversalController';
import { fmtDateTime } from '@/utils/format';

export function StockReversalListPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const { data, error } = useQuery(() => stockReversalController.list());
  return (
    <>
      <PageHeader title="Stock reversal" crumbs={[{ label: 'Pergerakan stok' }, { label: 'Stock reversal' }]}
        subtitle="Membatalkan dokumen stok yang sudah ditandatangani dengan baris kebalikannya. Setelah ditandatangani, dokumen asli berstatus di-reverse."
        actions={can('stock_reversal.manage') && <Btn variant="primary" icon="add" onClick={() => navigate(href.stockReversal('new'))}>Stock reversal baru</Btn>} />
      <Loaded data={data} error={error}>{rows => (
        <ListGrid<StockReversalRow> rows={rows} rowKey={r => r.id} label="Stock reversal" emptyText="Belum ada stock reversal."
          columns={[
            { key: 'documentNumber', header: 'Dokumen', width: 170, frozen: true, render: r => <AppLink code to={href.stockReversal(r.id)}>{r.documentNumber}</AppLink> },
            { key: 'status', header: 'Status', width: 140, render: r => <DocStatus status={r.status} /> },
            { key: 'originalNumber', header: 'Dokumen asli', width: 170, code: true },
            { key: 'originalType', header: 'Jenis asli', width: 160 },
            { key: 'lineCount', header: 'Baris', width: 80, align: 'end' },
            { key: 'createdByName', header: 'Dibuat oleh', width: 160 },
            { key: 'createdAt', header: 'Dibuat', width: 150, render: r => fmtDateTime(r.createdAt) },
          ]} />
      )}</Loaded>
    </>
  );
}

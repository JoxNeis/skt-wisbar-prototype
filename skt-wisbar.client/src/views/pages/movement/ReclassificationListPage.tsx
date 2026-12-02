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
import { itemReclassificationController, type ReclassificationRow, type ReclassSide } from '@/controllers/movement/ItemReclassificationController';
import { fmtDateTime, fmtQty } from '@/utils/format';

const side = (s: ReclassSide | null) => (s ? <span><span className="code">{s.itemCode}</span> · <span className="code">{s.batchCode}</span> · {fmtQty(s.amount, s.unitCode)} <span className="meta">({s.binCode})</span></span> : '—');

export function ReclassificationListPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const { data, error } = useQuery(() => itemReclassificationController.list());
  return (
    <>
      <PageHeader title="Reklasifikasi item" crumbs={[{ label: 'Pergerakan stok' }, { label: 'Reklasifikasi item' }]}
        subtitle="Mengubah item atau batch stok di bin: keluar sebagai item lama, masuk sebagai item baru di bin yang sama. Stok berubah saat ditandatangani."
        actions={can('item_reclassification.manage') && <Btn variant="primary" icon="add" onClick={() => navigate(href.reclassification('new'))}>Reklasifikasi baru</Btn>} />
      <Loaded data={data} error={error}>{rows => (
        <ListGrid<ReclassificationRow> rows={rows} rowKey={r => r.id} label="Reklasifikasi item" emptyText="Belum ada reklasifikasi."
          columns={[
            { key: 'documentNumber', header: 'Dokumen', width: 170, frozen: true, render: r => <AppLink code to={href.reclassification(r.id)}>{r.documentNumber}</AppLink> },
            { key: 'status', header: 'Status', width: 140, render: r => <DocStatus status={r.status} /> },
            { key: 'out', header: 'Keluar (lama)', width: 330, sortable: false, render: r => side(r.out) },
            { key: 'in', header: 'Masuk (baru)', width: 330, sortable: false, render: r => side(r.in) },
            { key: 'createdByName', header: 'Dibuat oleh', width: 160 },
            { key: 'createdAt', header: 'Dibuat', width: 150, render: r => fmtDateTime(r.createdAt) },
          ]} />
      )}</Loaded>
    </>
  );
}

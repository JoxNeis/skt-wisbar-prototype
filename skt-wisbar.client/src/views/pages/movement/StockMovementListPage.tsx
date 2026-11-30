import { useNavigate } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { stockMovementController, type StockMovementRow } from '@/controllers/movement/StockMovementController';
import { fmtDateTime } from '@/utils/format';

export function StockMovementListPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const { data, error } = useQuery(() => stockMovementController.list());
  const create = async () => { const id = await run(() => stockMovementController.create(null), 'Dokumen pindah bin dibuat'); if (id !== null) navigate(href.stockMovement(id)); };
  return (
    <>
      <PageHeader title="Pindah bin" crumbs={[{ label: 'Pergerakan stok' }, { label: 'Pindah bin' }]}
        subtitle="Memindahkan pallet antar bin di gudang yang sama. Tiap pindahan: scan label item, scan bin asal, scan bin tujuan, isi jumlah. Stok berubah saat dokumen ditandatangani."
        actions={can('stock_movement.manage') && <Btn variant="primary" icon="add" loading={pending} onClick={create}>Pindah bin baru</Btn>} />
      <Loaded data={data} error={error}>{rows => (
        <ListGrid<StockMovementRow> rows={rows} rowKey={r => r.id} label="Pindah bin" emptyText="Belum ada dokumen pindah bin."
          columns={[
            { key: 'documentNumber', header: 'Dokumen', width: 170, frozen: true, render: r => <AppLink code to={href.stockMovement(r.id)}>{r.documentNumber}</AppLink> },
            { key: 'status', header: 'Status', width: 140, render: r => <DocStatus status={r.status} /> },
            { key: 'moveCount', header: 'Pindahan', width: 100, align: 'end' },
            { key: 'summary', header: 'Ringkasan', width: 360 },
            { key: 'createdByName', header: 'Dibuat oleh', width: 160 },
            { key: 'createdAt', header: 'Dibuat', width: 150, render: r => fmtDateTime(r.createdAt) },
          ]} />
      )}</Loaded>
    </>
  );
}

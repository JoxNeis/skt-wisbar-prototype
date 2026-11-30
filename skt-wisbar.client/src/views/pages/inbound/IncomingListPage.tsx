import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader, Segmented } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { incomingController, type IncomingRow } from '@/controllers/inbound/IncomingController';
import { fmtDate, fmtQty } from '@/utils/format';

type Show = 'draft' | 'open' | 'all';

export function IncomingListPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const { data, error } = useQuery(() => incomingController.list());
  const [show, setShow] = useState<Show>('draft');
  const match = (r: IncomingRow, f: Show) => f === 'all' || (f === 'draft' ? r.status === 'unsigned' : r.status === 'signed' && r.putAway !== 'signed');
  const rows = useMemo(() => (data ?? []).filter(r => match(r, show)), [data, show]);
  const count = (f: Show) => data?.filter(r => match(r, f)).length ?? 0;
  return (
    <>
      <PageHeader title="Incoming" crumbs={[{ label: 'Inbound' }, { label: 'Incoming' }]}
        subtitle="Penerimaan barang terhadap surat jalan: scan label item, isi jumlah, timbang bila perlu, lalu atasan menandatangani."
        actions={can('incoming.manage') && <Btn variant="primary" icon="move_to_inbox" onClick={() => navigate('/inbound/incomings/new')}>Terima kiriman</Btn>} />
      <div style={{ marginBottom: 12 }}>
        <Segmented<Show> value={show} onChange={setShow} options={[
          { key: 'draft', label: 'Sedang diterima', count: count('draft') },
          { key: 'open', label: 'Ditandatangani, belum put away', count: count('open') },
          { key: 'all', label: 'Semua', count: count('all') },
        ]} />
      </div>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<IncomingRow> rows={rows} rowKey={r => r.id} label="Incoming" emptyText="Tidak ada incoming di tampilan ini."
          columns={[
            { key: 'documentNumber', header: 'Incoming', width: 160, frozen: true, render: r => <AppLink code to={href.incoming(r.id)}>{r.documentNumber}</AppLink> },
            { key: 'status', header: 'Status', width: 140, render: r => <DocStatus status={r.status} /> },
            { key: 'deliveryNumber', header: 'Surat jalan', width: 170, render: r => <AppLink code to={href.deliveryNote(r.deliveryNoteId)}>{r.deliveryNumber}</AppLink> },
            { key: 'fromName', header: 'Dari', width: 220 },
            { key: 'actualArrivalDate', header: 'Tiba', width: 110, render: r => fmtDate(r.actualArrivalDate) },
            { key: 'lineCount', header: 'Baris', width: 70, align: 'end' },
            { key: 'accepted', header: 'Diterima', width: 120, align: 'end', render: r => fmtQty(r.accepted, r.unitCode) },
            { key: 'rejected', header: 'Ditolak', width: 110, align: 'end', render: r => (r.rejected ? <span className="danger-text">{fmtQty(r.rejected, r.unitCode)}</span> : '—') },
            { key: 'plotting', header: 'Plotting', width: 190, render: r => <StatusTag kind="plotstate" value={r.plotting} /> },
            { key: 'putAway', header: 'Put away', width: 150, render: r => <StatusTag kind="putaway" value={r.putAway} /> },
            { key: 'createdByName', header: 'Dibuat oleh', width: 160 },
          ]} />
      )}</Loaded>
    </>
  );
}

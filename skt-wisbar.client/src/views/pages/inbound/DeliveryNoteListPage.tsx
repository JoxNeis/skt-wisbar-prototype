import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader, Segmented } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { deliveryNoteController, type DeliveryNoteRow, type DeliveryNoteState } from '@/controllers/inbound/DeliveryNoteController';
import { fmtDate } from '@/utils/format';

type Show = 'open' | DeliveryNoteState | 'out' | 'all';
const OPEN: DeliveryNoteState[] = ['expected', 'late', 'receiving'];

export function DeliveryNoteListPage() {
  const { can } = useSession();
  const navigate = useNavigate();
  const { data, error } = useQuery(() => deliveryNoteController.list());
  const [show, setShow] = useState<Show>('open');
  const match = (r: DeliveryNoteRow, f: Show) => f === 'all' || (f === 'open' ? OPEN.includes(r.state) : f === 'out' ? r.direction === 'out' : r.state === f);
  const rows = useMemo(() => (data ?? []).filter(r => match(r, show)), [data, show]);
  const count = (f: Show) => data?.filter(r => match(r, f)).length ?? 0;

  return (
    <>
      <PageHeader title="Surat jalan" crumbs={[{ label: 'Inbound' }, { label: 'Surat jalan' }]}
        subtitle="Apa yang dikirim supplier atau TPO. Surat jalan ditandatangani atasan, lalu penerimaannya dicatat di incoming."
        actions={can('delivery_note.manage') && <Btn variant="primary" icon="add" onClick={() => navigate(href.deliveryNote('new'))}>Surat jalan baru</Btn>} />
      <div style={{ marginBottom: 12 }}>
        <Segmented<Show> value={show} onChange={setShow} options={[
          { key: 'open', label: 'Belum diterima', count: count('open') },
          { key: 'draft', label: 'Draft', count: count('draft') },
          { key: 'late', label: 'Terlambat', count: count('late') },
          { key: 'received', label: 'Diterima', count: count('received') },
          { key: 'out', label: 'Keluar / outbound', count: count('out') },
          { key: 'all', label: 'Semua', count: count('all') },
        ]} />
      </div>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<DeliveryNoteRow> rows={rows} rowKey={r => r.id} label="Surat jalan" emptyText="Tidak ada surat jalan di tampilan ini."
          columns={[
            { key: 'deliveryNumber', header: 'Nomor surat jalan', width: 180, frozen: true, render: r => <AppLink code to={href.deliveryNote(r.id)}>{r.deliveryNumber}</AppLink> },
            { key: 'state', header: 'Status', width: 150, render: r => <StatusTag kind="dn" value={r.state} /> },
            { key: 'documentNumber', header: 'Dokumen', width: 150, code: true },
            { key: 'fromName', header: 'Dari', width: 220 },
            { key: 'toName', header: 'Ke', width: 200 },
            { key: 'estimatedArrivalDate', header: 'Perkiraan tiba', width: 120, render: r => fmtDate(r.estimatedArrivalDate) },
            { key: 'vehiclePlateNumber', header: 'Kendaraan', width: 110, code: true },
            { key: 'serviceName', header: 'Ekspedisi', width: 160 },
            { key: 'lineCount', header: 'Baris', width: 70, align: 'end' },
            { key: 'next', header: 'Langkah berikutnya', width: 190, sortable: false, render: r => {
              if (r.direction === 'out') return <span className="meta">{r.state === 'shipped' ? 'Sudah dikirim' : 'Dikirim lewat handover'}</span>;
              if (r.incomingId) return <AppLink code to={href.incoming(r.incomingId)}>{r.incomingNumber}</AppLink>;
              if (r.state === 'draft') return <span className="meta">Menunggu tanda tangan</span>;
              if (can('incoming.manage')) return <Btn size="sm" variant="primary" icon="move_to_inbox" onClick={() => navigate(href.receive(r.id))}>Terima</Btn>;
              return <span className="meta">Menunggu diterima</span>;
            } },
          ]} />
      )}</Loaded>
    </>
  );
}

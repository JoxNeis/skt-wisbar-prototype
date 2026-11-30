import { useNavigate, useParams } from 'react-router';
import { Alert } from 'enterract';
import { Card, EmptyState, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { HeadGrid } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { deliveryNoteController, type DeliveryNoteLineView, type DeliveryNoteRow } from '@/controllers/inbound/DeliveryNoteController';
import { DataTable } from '@/views/components/ListGrid';
import { AppLink } from '@/views/components/AppLink';
import { incomingController } from '@/controllers/inbound/IncomingController';
import { fmtDate, fmtQty } from '@/utils/format';

/** Receiving starts from a signed delivery note: the note is the reference the count is checked against. */
export function IncomingStartPage() {
  const { deliveryNoteId } = useParams();
  const { can } = useSession();
  const navigate = useNavigate();
  const { run, pending } = useCommand();
  const { data, error } = useQuery(async () => ({
    notes: await deliveryNoteController.list(),
    full: deliveryNoteId ? await deliveryNoteController.get(deliveryNoteId) : null,
  }), [deliveryNoteId]);
  const start = async (id: number) => {
    const incId = await run(() => incomingController.start(id), 'Penerimaan dimulai');
    if (incId !== null) navigate(href.incoming(incId));
  };

  return (
    <>
      <PageHeader title="Terima kiriman" crumbs={[{ label: 'Inbound' }, { label: 'Incoming', to: href.incomings() }, { label: 'Baru' }]}
        subtitle="Pilih surat jalan yang dibawa sopir. Saat truk dibongkar, scan label tiap item lalu isi jumlahnya." />
      {!can('incoming.manage') && <div style={{ marginBottom: 16 }}><Alert tone="info" title="Hanya Warehouse Admin dan Warehouse Staff yang mencatat incoming">Ganti persona di bilah atas.</Alert></div>}
      <Loaded data={data} error={error}>{d => {
        if (d.full) {
          const n = d.full.row;
          return (
            <Card title={n.deliveryNumber} note={`${n.fromName} → ${n.toName}`} actions={<StatusTag kind="dn" value={n.state} />}
              footer={<div className="row" style={{ justifyContent: 'flex-end', width: '100%', gap: 8 }}>
                <Btn onClick={() => navigate('/inbound/incomings/new')}>Pilih surat jalan lain</Btn>
                <Btn variant="primary" icon="move_to_inbox" loading={pending} disabled={!can('incoming.manage') || !!n.incomingId || d.full.note.status !== 'signed'} onClick={() => start(n.id)}>Mulai terima</Btn>
              </div>}>
              <div className="stack">
                <HeadGrid items={[
                  { label: 'Perkiraan tiba', value: fmtDate(n.estimatedArrivalDate) }, { label: 'Kendaraan', value: <span className="code">{n.vehiclePlateNumber}</span> },
                  { label: 'Ekspedisi', value: n.serviceName }, { label: 'Dokumen', value: <span className="code">{n.documentNumber}</span> },
                ]} />
                {d.full.note.status !== 'signed' && <Alert tone="warning" title="Surat jalan belum ditandatangani">Barang baru bisa diterima setelah atasan pembuat menandatangani surat jalan.</Alert>}
                {n.incomingId && <Alert tone="info" title={`Sudah diterima di ${n.incomingNumber}`} actions={<Btn size="sm" onClick={() => navigate(href.incoming(n.incomingId!))}>Buka</Btn>} />}
                <DataTable<DeliveryNoteLineView> rows={d.full.lines} rowKey={l => l.id} label="Baris surat jalan"
                  columns={[
                    { key: 'itemCode', header: 'Item', width: 280, value: l => `${l.itemCode} ${l.itemName}` },
                    { key: 'batchCode', header: 'Batch', width: 140, code: true },
                    { key: 'amount', header: 'Jumlah', width: 130, align: 'end', value: l => fmtQty(l.amount, l.unitCode) },
                    { key: 'baseAmount', header: 'Jumlah dasar', width: 140, align: 'end', value: l => fmtQty(l.baseAmount, l.baseUnitCode) },
                  ]} />
              </div>
            </Card>
          );
        }
        const waiting = d.notes.filter(n => n.direction === 'in' && (n.state === 'expected' || n.state === 'late'));
        return (
          <Card title="Surat jalan yang menunggu diterima" note={`${waiting.length} surat jalan`} flush>
            {waiting.length ? (
              <DataTable<DeliveryNoteRow> rows={waiting} rowKey={n => n.id} label="Surat jalan yang menunggu"
                columns={[
                  { key: 'deliveryNumber', header: 'Nomor surat jalan', width: 190, render: n => <AppLink code to={href.receive(n.id)}>{n.deliveryNumber}</AppLink> },
                  { key: 'fromName', header: 'Dari', width: 240 },
                  { key: 'estimatedArrivalDate', header: 'Perkiraan tiba', width: 130, value: n => fmtDate(n.estimatedArrivalDate) },
                  { key: 'state', header: 'Status', width: 150, render: n => <StatusTag kind="dn" value={n.state} /> },
                  { key: 'pick', header: '', width: 110, sortable: false, render: n => <Btn size="sm" variant="primary" onClick={() => navigate(href.receive(n.id))}>Pilih</Btn> },
                ]} />
            ) : <EmptyState icon="local_shipping" title="Tidak ada kiriman yang menunggu">Surat jalan harus ditandatangani dulu sebelum bisa diterima.</EmptyState>}
          </Card>
        );
      }}</Loaded>
    </>
  );
}

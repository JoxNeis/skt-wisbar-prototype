import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader, Segmented } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { putAwayController, type PutAwayRow } from '@/controllers/inbound/PutAwayController';
import { fmtDate } from '@/utils/format';
import { sourceHref } from './sourceLinks';

type Show = 'open' | 'all';

export function PutAwayListPage() {
  const navigate = useNavigate();
  const { data, error } = useQuery(() => putAwayController.list());
  const [show, setShow] = useState<Show>('open');
  const isOpen = (r: PutAwayRow) => r.tasksOpen > 0 || r.putAwayStatus === 'unsigned';
  const rows = useMemo(() => (data ?? []).filter(r => show === 'all' || isOpen(r)), [data, show]);
  return (
    <>
      <PageHeader title="Put away" crumbs={[{ label: 'Inbound' }, { label: 'Put away' }]}
        subtitle="Barang yang sudah di-plot dan menunggu ditaruh di bin. Di setiap bin: scan label item, scan bin, lalu isi jumlah. Stok bin naik saat put away ditandatangani." />
      <div style={{ marginBottom: 12 }}>
        <Segmented<Show> value={show} onChange={setShow} options={[{ key: 'open', label: 'Perlu dikerjakan', count: data?.filter(isOpen).length ?? 0 }, { key: 'all', label: 'Semua', count: data?.length ?? 0 }]} />
      </div>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<PutAwayRow> rows={rows} rowKey={r => `${r.headerType}-${r.headerId}`} label="Put away" emptyText="Tidak ada yang perlu di-put away. Buat plotting dulu."
          columns={[
            { key: 'documentNumber', header: 'Dokumen sumber', width: 170, frozen: true, render: r => <AppLink code to={sourceHref(r.headerType, r.headerId)}>{r.documentNumber}</AppLink> },
            { key: 'typeLabel', header: 'Jenis', width: 130 },
            { key: 'label', header: 'Keterangan', width: 240 },
            { key: 'date', header: 'Tanggal', width: 110, render: r => fmtDate(r.date) },
            { key: 'putAwayNumber', header: 'Put away', width: 160, code: true },
            { key: 'putAwayStatus', header: 'Status', width: 150, render: r => <StatusTag kind="putaway" value={r.putAwayStatus} /> },
            { key: 'tasksOpen', header: 'Bin menunggu', width: 120, align: 'end' },
            { key: 'linesDone', header: 'Baris selesai', width: 120, align: 'end' },
            { key: 'openToPlot', header: 'Belum di-plot', width: 120, align: 'end' },
            { key: 'go', header: '', width: 140, sortable: false, render: r => (
              <Btn size="sm" variant={isOpen(r) ? 'primary' : 'ghost'} onClick={() => navigate(href.putAway(r.headerType, r.headerId))}>{r.tasksOpen ? 'Mulai scan' : 'Lihat'}</Btn>
            ) },
          ]} />
      )}</Loaded>
    </>
  );
}

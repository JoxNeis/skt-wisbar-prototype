import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader, Segmented } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { Tag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { plottingController, type PlottingSourceRow } from '@/controllers/inbound/PlottingController';
import { fmtDate } from '@/utils/format';
import { sourceHref } from './sourceLinks';

type Show = 'open' | 'all';

export function PlottingListPage() {
  const navigate = useNavigate();
  const { data, error } = useQuery(() => plottingController.sources());
  const [show, setShow] = useState<Show>('open');
  const rows = useMemo(() => (data ?? []).filter(r => show === 'all' || r.openLines > 0), [data, show]);
  return (
    <>
      <PageHeader title="Plotting" crumbs={[{ label: 'Inbound' }, { label: 'Plotting' }]}
        subtitle="Merencanakan bin tujuan untuk barang yang masuk: incoming yang sudah ditandatangani, handover ke gudang ini, dan retur dari lembar harian. WisBar mengusulkan bin; Anda menerima atau mengatur sendiri." />
      <div style={{ marginBottom: 12 }}>
        <Segmented<Show> value={show} onChange={setShow} options={[
          { key: 'open', label: 'Perlu plotting', count: data?.filter(r => r.openLines > 0).length ?? 0 },
          { key: 'all', label: 'Semua', count: data?.length ?? 0 },
        ]} />
      </div>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<PlottingSourceRow> rows={rows} rowKey={r => `${r.headerType}-${r.headerId}`} label="Sumber plotting" emptyText="Tidak ada yang perlu di-plot."
          columns={[
            { key: 'documentNumber', header: 'Dokumen sumber', width: 170, frozen: true, render: r => <AppLink code to={sourceHref(r.headerType, r.headerId)}>{r.documentNumber}</AppLink> },
            { key: 'typeLabel', header: 'Jenis', width: 140 },
            { key: 'label', header: 'Keterangan', width: 260 },
            { key: 'date', header: 'Tanggal', width: 110, render: r => fmtDate(r.date) },
            { key: 'lineCount', header: 'Baris', width: 70, align: 'end' },
            { key: 'openLines', header: 'Belum di-plot', width: 120, align: 'end', render: r => (r.openLines ? <Tag hue="warning" icon="pending_actions">{r.openLines} baris</Tag> : <Tag hue="success" icon="check">Selesai</Tag>) },
            { key: 'plannedCount', header: 'Direncanakan', width: 120, align: 'end' },
            { key: 'putAwayCount', header: 'Sudah put away', width: 130, align: 'end' },
            { key: 'go', header: '', width: 140, sortable: false, render: r => (
              <Btn size="sm" variant={r.openLines ? 'primary' : 'ghost'} onClick={() => navigate(href.plotting(r.headerType, r.headerId))}>{r.openLines ? 'Plotting' : 'Lihat'}</Btn>
            ) },
          ]} />
      )}</Loaded>
    </>
  );
}

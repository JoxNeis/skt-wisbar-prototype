import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { AppLink } from '@/views/components/AppLink';
import { PageHeader, Segmented } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { DocStatus, StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { ListGrid } from '@/views/components/ListGrid';
import { Progress } from '@/views/components/flow';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href, requestTypeOfSlug } from '@/views/app/links';
import { requestController, REQUEST_PERMISSION, type RequestRow } from '@/controllers/request/RequestController';
import { fmtDate } from '@/utils/format';
import { NotFoundPage } from '@/views/pages/shell/NotFoundPage';
import { REQUEST_INFO } from './requestInfo';

type Show = 'open' | 'done' | 'all';
const isOpen = (r: RequestRow) => r.status === 'unsigned' || r.requestStatus === 'open' || r.requestStatus === 'in_progress';

export function RequestListPage() {
  const type = requestTypeOfSlug(useParams().type);
  if (!type) return <NotFoundPage />;
  return <RequestList key={type} type={type} />;
}

function RequestList({ type }: { type: NonNullable<ReturnType<typeof requestTypeOfSlug>> }) {
  const { can } = useSession();
  const navigate = useNavigate();
  const info = REQUEST_INFO[type];
  const { data, error } = useQuery(() => requestController.list(type), [type]);
  const [show, setShow] = useState<Show>('open');
  const rows = useMemo(() => (data ?? []).filter(r => show === 'all' || (show === 'open' ? isOpen(r) : !isOpen(r))), [data, show]);
  const withProduction = type === 'production_order' || type === 'production_return' || type === 'production_reject';
  return (
    <>
      <PageHeader title={info.title} crumbs={[{ label: 'Permintaan' }, { label: info.title }]} subtitle={info.subtitle}
        actions={can(REQUEST_PERMISSION[type]) && <Btn variant="primary" icon="add" onClick={() => navigate(href.request(type, 'new'))}>{info.title} baru</Btn>} />
      <div style={{ marginBottom: 12 }}>
        <Segmented<Show> value={show} onChange={setShow} options={[
          { key: 'open', label: 'Berjalan', count: data?.filter(isOpen).length ?? 0 },
          { key: 'done', label: 'Selesai / batal', count: data?.filter(r => !isOpen(r)).length ?? 0 },
          { key: 'all', label: 'Semua', count: data?.length ?? 0 },
        ]} />
      </div>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<RequestRow> rows={rows} rowKey={r => r.id} label={info.title} emptyText="Tidak ada permintaan di tampilan ini."
          columns={[
            { key: 'documentNumber', header: 'Dokumen', width: 160, frozen: true, render: r => <AppLink code to={href.request(type, r.id)}>{r.documentNumber}</AppLink> },
            { key: 'status', header: 'Dokumen', width: 140, render: r => <DocStatus status={r.status} /> },
            { key: 'requestStatus', header: 'Pemenuhan', width: 130, render: r => <StatusTag kind="request" value={r.requestStatus} /> },
            ...(withProduction ? [
              { key: 'productionName', header: 'Produksi', width: 170 },
              { key: 'productionDate', header: 'Tanggal produksi', width: 130, render: (r: RequestRow) => fmtDate(r.productionDate) },
            ] : []),
            { key: 'fromLabel', header: 'Dari', width: 200 },
            { key: 'toLabel', header: 'Ke', width: 200 },
            { key: 'lineCount', header: 'Baris', width: 70, align: 'end' },
            { key: 'progress', header: 'Terpenuhi', width: 170, render: r => <Progress value={r.progress} total={100} /> },
            { key: 'nextStep', header: 'Langkah berikutnya', width: 170 },
            { key: 'createdByName', header: 'Dibuat oleh', width: 150 },
          ]} />
      )}</Loaded>
    </>
  );
}

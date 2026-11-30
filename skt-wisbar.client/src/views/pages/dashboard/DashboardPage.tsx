import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { ProgressBar, Widget } from 'enterract';
import { EmptyState, Kpi, PageHeader } from '@/views/components/layout';
import { AppLink } from '@/views/components/AppLink';
import { StatusTag } from '@/views/components/Tag';
import { Btn } from '@/views/components/Btn';
import { DataTable } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { useSession } from '@/views/app/SessionProvider';
import { href } from '@/views/app/links';
import { dashboardController, type DashboardData } from '@/controllers/dashboard/DashboardController';
import { MessageManager } from '@/managers/MessageManager';
import { fmtDate, fmtLongToday } from '@/utils/format';
import { TaskList } from './TaskList';
import s from './dashboard.module.css';

const occTone = (p: number | null) => (p === null ? 'primary' : p > 100 ? 'danger' : p >= 80 ? 'warning' : 'success');
type ExpiryRow = DashboardData['expiry'][number];

export function DashboardPage() {
  const { user } = useSession();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useQuery(() => dashboardController.load());
  // every tile shows its own loading and error state (enterract Widget), so one failure never blanks the page
  const state = { loading: loading && !data, error: error ? `${MessageManager.text(error.code)} (${error.code})` : undefined, onRetry: error ? reload : undefined };
  const k = data?.kpis;

  return (
    <>
      <PageHeader title="Dashboard" subtitle={`${fmtLongToday()} · ${user?.jobdesks.join(', ') || 'Admin'} · ${user?.locationName ?? ''}`}
        actions={<Btn icon="qr_code_scanner" onClick={() => document.querySelector<HTMLInputElement>('input[aria-label="Cari atau scan"], [role="combobox"][aria-label="Cari atau scan"]')?.focus()}>Scan atau cari</Btn>} />

      <div className={s.kpis}>
        <Kpi label="Menunggu Anda" value={k?.waiting ?? '–'} note="Hanya Anda yang bisa melanjutkan" highlight onClick={() => navigate('/tasks')} />
        <Kpi label="Kiriman hari ini" value={k?.deliveriesToday ?? '–'} note={k ? `${k.toReceive} belum diterima` : undefined} onClick={() => navigate(href.deliveryNotes())} />
        <Kpi label="Kiriman terlambat" value={k?.late ?? '–'} note={k ? (k.late ? 'Lewat perkiraan tiba' : 'Tidak ada') : undefined} onClick={() => navigate(href.deliveryNotes())} />
        <Kpi label="Perlu tanda tangan" value={k?.toSign ?? '–'} note="Dokumen dari bawahan Anda" onClick={() => navigate('/tasks')} />
        <Kpi label="Perlu plotting" value={k?.toPlot ?? '–'} note="Incoming, handover, retur" onClick={() => navigate(href.plottings())} />
        <Kpi label="Hampir kedaluwarsa" value={k?.nearExpiry ?? '–'} note="Dalam 30 hari atau lewat" onClick={() => navigate('/inventory/stock?expiry=1')} />
      </div>

      <div className={s.grid}>
        <div className="stack">
          <Widget title="Tugas saya" subtitle={k ? `${k.waiting} menunggu` : undefined} {...state}
            footer={<AppLink to="/tasks">Lihat semua tugas</AppLink>}>
            {data && (data.tasks.length ? <TaskList tasks={data.tasks} limit={6} /> : <EmptyState icon="done_all" title="Tidak ada yang menunggu Anda">Pekerjaan baru muncul di sini begitu sampai ke Anda.</EmptyState>)}
          </Widget>
          <Widget title="Produksi hari ini" subtitle="Lembar harian dan production order per produksi" {...state}>
            {data && (data.production.length ? data.production.map(line => (
              <div key={line.productionId} className={s.prodLine}>
                <strong>{line.name}</strong>
                <div className={s.prodRows}>
                  <AppLink to={href.daySheet(line.productionId)}>{line.daySheet ? `Lembar harian ${line.daySheet.number} · ${line.daySheet.usages} pemakaian` : 'Lembar harian belum dibuka'}</AppLink>
                  {line.daySheet ? <StatusTag kind="document" value={line.daySheet.status} /> : <StatusTag kind="request" value="open" text="Belum dibuka" />}
                  {line.orders.map(o => (
                    <Row key={o.id} to={href.request('production_order', o.id)} label={`${o.number} · untuk ${fmtDate(o.date)}`}
                      tag={o.status === 'unsigned' ? <StatusTag kind="document" value="unsigned" /> : <StatusTag kind="request" value={o.requestStatus} />} />
                  ))}
                </div>
              </div>
            )) : <EmptyState icon="factory" title="Tidak ada produksi di lokasi ini" />)}
          </Widget>
        </div>
        <div className="stack">
          <Widget title="Keterisian gudang" subtitle="Stok dibanding maksimum designasi" {...state} footer={<AppLink to={href.map()}>Buka peta gudang</AppLink>}>
            {data && (
              <div className={s.occList}>
                {data.occupancy.map(o => (
                  <button key={o.warehouseId} type="button" className={s.occ} onClick={() => navigate(href.map(o.warehouseId))}>
                    <ProgressBar value={Math.min(100, o.percent ?? 0)} max={100} tone={occTone(o.percent)} showValue valueText={o.percent === null ? '—' : `${o.percent}%`}
                      label={<span className="strong">{o.code} · {o.name}</span>} />
                    <span className="meta">{o.note}</span>
                  </button>
                ))}
              </div>
            )}
          </Widget>
          <Widget title="Pantauan kedaluwarsa" subtitle="FEFO: pakai ini lebih dulu" {...state}>
            {data && (data.expiry.length ? (
              <DataTable<ExpiryRow> rows={data.expiry} rowKey={e => e.inventoryId} label="Pantauan kedaluwarsa"
                columns={[
                  { key: 'batchCode', header: 'Batch', width: 150, render: e => <AppLink code to={href.stock(e.batchCode)}>{e.batchCode}</AppLink> },
                  { key: 'binCode', header: 'Bin', width: 110, code: true },
                  { key: 'expiryDate', header: 'Kedaluwarsa', width: 120, value: e => fmtDate(e.expiryDate) },
                  { key: 'expiry', header: 'Sisa', width: 150, render: e => <StatusTag kind="expiry" value={e.expiry} text={e.daysLeft === null ? undefined : e.daysLeft < 0 ? `Lewat ${Math.abs(e.daysLeft)} hari` : `${e.daysLeft} hari lagi`} /> },
                ]} />
            ) : <EmptyState icon="verified" title="Tidak ada yang segera kedaluwarsa" />)}
          </Widget>
        </div>
      </div>
    </>
  );
}

function Row({ to, label, tag }: { to: string; label: string; tag: ReactNode }) {
  return <><AppLink to={to}>{label}</AppLink>{tag}</>;
}

import { useMemo, useState } from 'react';
import { AppLink } from '@/views/components/AppLink';

import { Filters, PageHeader } from '@/views/components/layout';
import { DocStatus, StatusTag } from '@/views/components/Tag';
import { Loaded } from '@/views/components/feedback';
import { Choice, Search } from '@/views/components/fields';
import { ListGrid } from '@/views/components/ListGrid';
import { useQuery } from '@/views/components/hooks';
import { documentHref } from '@/views/app/links';
import { recordsController, type ActivityRow, type DocumentRow, type SignOffRow, type SystemLogRow } from '@/controllers/records/RecordsController';
import { HEADER_LABEL } from '@/models/documentTypes';
import { HEADER_TYPES, type HeaderType } from '@/models/enums';
import { fmtDateTime } from '@/utils/format';

const matches = (q: string, ...values: Array<string | null | undefined>) => !q.trim() || values.some(v => (v ?? '').toLowerCase().includes(q.trim().toLowerCase()));

export function DocumentsPage() {
  const { data, error } = useQuery(() => recordsController.documents());
  const [q, setQ] = useState('');
  const [type, setType] = useState<HeaderType | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const rows = useMemo(() => (data ?? []).filter(d => (!type || d.type === type) && (!status || (status === 'deleted' ? d.deleted : !d.deleted && d.status === status)) && matches(q, d.documentNumber, d.createdByName, d.remarks)), [data, q, type, status]);
  return (
    <>
      <PageHeader title="Semua dokumen" crumbs={[{ label: 'Catatan' }, { label: 'Semua dokumen' }]} subtitle="Setiap dokumen di lokasi ini, terbaru di atas, termasuk draft yang dihapus." />
      <Filters>
        <div style={{ width: 260 }}><Search placeholder="Nomor, pembuat atau catatan" value={q} onChange={v => setQ(v ?? '')} /></div>
        <div style={{ width: 220 }}><Choice<HeaderType> label="Jenis" clearable value={type} onChange={setType} options={HEADER_TYPES.map(t => ({ key: t, label: HEADER_LABEL[t] }))} /></div>
        <div style={{ width: 200 }}><Choice<string> label="Status" clearable value={status} onChange={setStatus} options={[{ key: 'unsigned', label: 'Draft' }, { key: 'signed', label: 'Ditandatangani' }, { key: 'reversed', label: 'Di-reverse' }, { key: 'deleted', label: 'Dihapus' }]} /></div>
      </Filters>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<DocumentRow> rows={rows} rowKey={r => r.id} label="Dokumen"
          columns={[
            { key: 'documentNumber', header: 'Nomor', width: 170, frozen: true, render: r => <AppLink code to={documentHref(r.type, r.id)}>{r.documentNumber}</AppLink> },
            { key: 'typeLabel', header: 'Jenis', width: 160 },
            { key: 'status', header: 'Status', width: 140, render: r => <DocStatus status={r.status} deleted={r.deleted} /> },
            { key: 'createdByName', header: 'Dibuat oleh', width: 160 },
            { key: 'createdAt', header: 'Dibuat', width: 150, render: r => fmtDateTime(r.createdAt) },
            { key: 'signedByName', header: 'Ditandatangani oleh', width: 170 },
            { key: 'signedAt', header: 'Ditandatangani', width: 150, render: r => fmtDateTime(r.signedAt) },
            { key: 'remarks', header: 'Catatan', width: 260 },
          ]} />
      )}</Loaded>
    </>
  );
}

export function SignOffsPage() {
  const { data, error } = useQuery(() => recordsController.signOffs());
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data ?? []).filter(s => matches(q, s.documentNumber, s.signedByName, s.remarks, s.typeLabel)), [data, q]);
  return (
    <>
      <PageHeader title="Tanda tangan" crumbs={[{ label: 'Catatan' }, { label: 'Tanda tangan' }]}
        subtitle="Setiap keputusan tanda tangan dan penolakan. Hash membuktikan isi yang ditandatangani tidak berubah." />
      <Filters><div style={{ width: 280 }}><Search placeholder="Nomor, nama atau catatan" value={q} onChange={v => setQ(v ?? '')} /></div></Filters>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<SignOffRow> rows={rows} rowKey={r => r.id} label="Tanda tangan"
          columns={[
            { key: 'signedAt', header: 'Waktu', width: 150, render: r => fmtDateTime(r.signedAt) },
            { key: 'documentNumber', header: 'Dokumen', width: 170, render: r => <AppLink code to={documentHref(r.type, r.headerId)}>{r.documentNumber}</AppLink> },
            { key: 'typeLabel', header: 'Jenis', width: 150 },
            { key: 'decision', header: 'Keputusan', width: 150, render: r => <StatusTag kind="signoff" value={r.decision} /> },
            { key: 'signedByName', header: 'Oleh', width: 170 },
            { key: 'remarks', header: 'Catatan', width: 260 },
            { key: 'hashKey', header: 'Hash', width: 180, value: r => r.hashKey, render: r => <span className="code meta">{r.hashKey ? `${r.hashKey.slice(0, 20)}…` : '—'}</span> },
          ]} />
      )}</Loaded>
    </>
  );
}

export function ActivityPage() {
  const { data, error } = useQuery(() => recordsController.activity());
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data ?? []).filter(a => matches(q, a.actorName, a.action, a.description, a.entityType)), [data, q]);
  return (
    <>
      <PageHeader title="Log aktivitas" crumbs={[{ label: 'Catatan' }, { label: 'Log aktivitas' }]} subtitle="Siapa melakukan apa dan kapan: masuk, membuat dokumen, tanda tangan, perubahan data master." />
      <Filters><div style={{ width: 280 }}><Search placeholder="Nama, aksi atau keterangan" value={q} onChange={v => setQ(v ?? '')} /></div></Filters>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<ActivityRow> rows={rows} rowKey={r => r.id} label="Log aktivitas"
          columns={[
            { key: 'createdAt', header: 'Waktu', width: 150, render: r => fmtDateTime(r.createdAt) },
            { key: 'actorName', header: 'Oleh', width: 170 },
            { key: 'action', header: 'Aksi', width: 170, code: true },
            { key: 'entityType', header: 'Objek', width: 160, value: r => (r.entityType ? `${r.entityType} #${r.entityId ?? ''}` : null) },
            { key: 'description', header: 'Keterangan', width: 380 },
            { key: 'outcome', header: 'Hasil', width: 120, render: r => <StatusTag kind="outcome" value={r.outcome} /> },
          ]} />
      )}</Loaded>
    </>
  );
}

export function SystemLogPage() {
  const { data, error } = useQuery(() => recordsController.systemLogs());
  const [q, setQ] = useState('');
  const rows = useMemo(() => (data ?? []).filter(s => matches(q, s.eventName, s.message, s.operation, s.actorName)), [data, q]);
  return (
    <>
      <PageHeader title="Log sistem" crumbs={[{ label: 'Catatan' }, { label: 'Log sistem' }]} subtitle="Permintaan yang gagal di server (kode pesan, operasi, status HTTP). Tetap tersimpan walau transaksi dibatalkan." />
      <Filters><div style={{ width: 280 }}><Search placeholder="Kode, pesan atau operasi" value={q} onChange={v => setQ(v ?? '')} /></div></Filters>
      <Loaded data={data} error={error}>{() => (
        <ListGrid<SystemLogRow> rows={rows} rowKey={r => r.id} label="Log sistem" emptyText="Belum ada kesalahan tercatat."
          columns={[
            { key: 'occurredAt', header: 'Waktu', width: 150, render: r => fmtDateTime(r.occurredAt) },
            { key: 'severity', header: 'Tingkat', width: 120, render: r => <StatusTag kind="severity" value={r.severity} /> },
            { key: 'eventName', header: 'Kode', width: 260, code: true },
            { key: 'operation', header: 'Operasi', width: 220, code: true },
            { key: 'httpStatusCode', header: 'HTTP', width: 80, align: 'end' },
            { key: 'actorName', header: 'User', width: 160 },
            { key: 'message', header: 'Pesan', width: 320 },
          ]} />
      )}</Loaded>
    </>
  );
}

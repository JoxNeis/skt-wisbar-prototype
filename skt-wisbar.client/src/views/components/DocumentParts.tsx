import { useRef, useState, type ReactNode } from 'react';
import { Alert, StatusBadge, SummaryCard, ValueDisplay, WorkflowStages } from 'enterract';
import { Icon } from './Icon';
import { Btn } from './Btn';
import { StatusTag } from './Tag';
import { Card } from './layout';
import { DataTable } from './ListGrid';
import { ConfirmDialog } from './fields';
import { useCommand } from './hooks';
import { documentController, type DocumentMeta, type SignOffView } from '@/controllers/document/DocumentController';
import { cx, fmtDateTime } from '@/utils/format';
import s from './documents.module.css';

export interface TrackStep { label: string; state: 'done' | 'current' | 'todo' | 'signed' }

/** Where this document is in its flow (enterract WorkflowStages): steps before the current one are done. */
export function StepTracker({ steps }: { steps: TrackStep[] }) {
  const index = steps.findIndex(st => st.state === 'current' || st.state === 'todo');
  const stages = steps.map((st, i) => ({ key: String(i), label: st.label }));
  return (
    <div className={s.tracker}>
      <WorkflowStages aria-label="Tahapan" stages={stages} current={String(index < 0 ? steps.length - 1 : index)} currentState={index < 0 ? 'complete' : 'active'} />
    </div>
  );
}

/** A signed document is locked; a stock document is corrected with a stock reversal. */
export function LockBar({ signed, reversed, extra }: { signed: SignOffView | null; reversed?: boolean; extra?: ReactNode }) {
  return (
    <Alert tone="info" className={cx('wb-signed', s.lockBar)} icon={<Icon name="lock" size={18} />} actions={extra}>
      <strong>Ditandatangani</strong> oleh {signed?.signedByName ?? '—'} · {fmtDateTime(signed?.signedAt)}.{' '}
      {reversed ? 'Dokumen ini sudah di-reverse.' : 'Dokumen terkunci dan tidak bisa diubah.'}
      {signed?.hashKey && <span className={s.hash} title="hash_key: bukti isi yang ditandatangani tidak berubah"> #{signed.hashKey.slice(0, 16)}</span>}
    </Alert>
  );
}

/** Labelled read-only values of a document header (enterract ValueDisplay). */
export function HeadGrid({ items }: { items: Array<{ label: string; value: ReactNode }> }) {
  return (
    <div className={s.headGrid}>
      {items.map(it => {
        const plain = typeof it.value === 'string' || typeof it.value === 'number';
        return <ValueDisplay key={it.label} label={it.label} value={plain ? it.value : it.value === null || it.value === undefined ? null : '·'} emptyText="—"
          render={plain ? undefined : () => it.value} />;
      })}
    </div>
  );
}

/** Delivery note quantity vs what was counted (enterract SummaryCard). */
export function QuantityStrip({ expected, accepted, rejected, unit }: { expected: number; accepted: number; rejected: number; unit: string }) {
  const diff = Math.round((accepted + rejected - expected) * 1000) / 1000;
  const state = diff === 0 ? 'equal' : diff < 0 ? 'short' : 'over';
  return (
    <SummaryCard className={s.qstrip} title={`Jumlah (${unit})`}
      adornment={<StatusTag kind="quantity" value={state} text={state === 'equal' ? 'Sesuai' : `${state === 'short' ? 'Kurang' : 'Lebih'} ${Math.abs(diff)} ${unit}`} />}
      items={[
        { label: 'Di surat jalan', value: expected, type: 'number' },
        { label: 'Diterima', value: accepted, type: 'number', emphasis: true },
        { label: 'Ditolak', value: rejected, type: 'number' },
      ]} />
  );
}

export function Differs({ from }: { from: string }) {
  return <span className={s.differs} title="Berbeda dengan surat jalan"><Icon name="edit" size={12} />Surat jalan: {from}</span>;
}

/** Sticky bar at the bottom of a form page. */
export function ActionsBar({ children }: { children: ReactNode }) {
  return <div className={s.actionsBar}>{children}</div>;
}

/**
 * Signing a document. Only the creator's supervisor signs or rejects (with a reason); the creator can delete the
 * draft. A rejection keeps the draft so the creator can fix it. `blockers` are what must be done before signing.
 * (enterract's ApprovalPanel has fixed English labels, so the panel is composed from Panel, Alert and Button.)
 */
export function SignPanel({ meta, blockers = [], onDone, onDeleted, what }: {
  meta: DocumentMeta; blockers?: string[]; onDone: () => void; onDeleted?: () => void; what?: string;
}) {
  const { run, pending } = useCommand();
  const [dialog, setDialog] = useState<null | 'sign' | 'reject' | 'delete'>(null);
  const label = what ?? meta.typeLabel.toLowerCase();
  if (meta.isDeleted) return <Alert tone="info" title="Draft ini sudah dihapus" />;
  if (meta.status !== 'unsigned') return null;

  const act = async (reason: string) => {
    const kind = dialog;
    setDialog(null);
    if (kind === 'sign') { if (await run(() => documentController.sign(meta.id), `${meta.documentNumber} ditandatangani`) !== null) onDone(); }
    if (kind === 'reject') { if (await run(() => documentController.reject(meta.id, reason), `${meta.documentNumber} ditolak`) !== null) onDone(); }
    if (kind === 'delete') { if (await run(() => documentController.deleteDraft(meta.id), `Draft ${meta.documentNumber} dihapus`) !== null) (onDeleted ?? onDone)(); }
  };

  return (
    <Card title="Tanda tangan" note={meta.supervisorName ? `Ditandatangani oleh atasan pembuat: ${meta.supervisorName}` : 'Pembuat belum punya atasan: tidak ada yang bisa menandatangani'}>
      <div className="stack">
        {meta.lastRejection && (
          <Alert tone="error" title={`Ditolak oleh ${meta.lastRejection.signedByName} · ${fmtDateTime(meta.lastRejection.signedAt)}`}>
            “{meta.lastRejection.remarks}”. {meta.isCreator ? 'Perbaiki draft ini; atasan bisa menandatanganinya lagi.' : 'Pembuat perlu memperbaiki draft ini.'}
          </Alert>
        )}
        {blockers.length > 0 && (
          <Alert tone="warning" title="Belum bisa ditandatangani">
            <ul style={{ margin: 0, paddingLeft: 18 }}>{blockers.map(b => <li key={b}>{b}</li>)}</ul>
          </Alert>
        )}
        <div className={s.signBox}>
          <div className={cx(s.signWho, 'grow')}>
            <span className={s.avatar}><Icon name="draw" size={18} /></span>
            <div>
              <div className="strong">Dibuat oleh {meta.createdByName}</div>
              <div className="meta">{fmtDateTime(meta.createdAt)} · menunggu tanda tangan {meta.supervisorName ?? '—'}</div>
            </div>
          </div>
          {meta.isCreator && <Btn variant="danger" icon="delete" onClick={() => setDialog('delete')}>Hapus draft</Btn>}
          {meta.canSign && <>
            <Btn variant="danger" icon="gpp_bad" onClick={() => setDialog('reject')}>Tolak</Btn>
            <Btn variant="primary" icon="draw" loading={pending} disabled={blockers.length > 0} onClick={() => setDialog('sign')}>Tanda tangani</Btn>
          </>}
          {!meta.canSign && !meta.isCreator && <span className="meta">Hanya {meta.supervisorName ?? 'atasan pembuat'} yang bisa menandatangani.</span>}
          {meta.isCreator && <span className="meta">Anda tidak bisa menandatangani dokumen sendiri.</span>}
        </div>
      </div>
      <ConfirmDialog open={dialog === 'sign'} title={`Tanda tangani ${meta.documentNumber}?`} confirmLabel="Tanda tangani" busy={pending} onClose={() => setDialog(null)} onConfirm={act}>
        {`Tanda tangan dicatat dengan nama dan waktu Anda, lalu ${label} ini terkunci dan tidak bisa diubah.`}
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'reject'} title={`Tolak ${meta.documentNumber}?`} confirmLabel="Tolak" tone="danger" busy={pending} onClose={() => setDialog(null)} onConfirm={act}
        reason={{ label: 'Alasan penolakan', required: true, placeholder: 'Mis. jumlah di baris 2 salah' }}>
        <p>Draft tetap ada; {meta.createdByName} melihat alasan Anda dan memperbaikinya.</p>
      </ConfirmDialog>
      <ConfirmDialog open={dialog === 'delete'} title={`Hapus draft ${meta.documentNumber}?`} confirmLabel="Hapus draft" tone="danger" busy={pending} onClose={() => setDialog(null)} onConfirm={act}>
        {`Draft dihapus (soft delete) dan nomornya tidak dipakai lagi.`}
      </ConfirmDialog>
    </Card>
  );
}

/** Every sign and reject decision on the document, newest first. */
export function SignOffHistory({ signOffs }: { signOffs: SignOffView[] }) {
  if (!signOffs.length) return null;
  return (
    <Card title="Riwayat tanda tangan" flush>
      <DataTable<SignOffView> rows={[...signOffs].sort((a, b) => b.signedAt.localeCompare(a.signedAt))} rowKey={so => so.id} label="Riwayat tanda tangan"
        columns={[
          { key: 'decision', header: 'Keputusan', width: 150, render: so => <StatusTag kind="signoff" value={so.decision} /> },
          { key: 'signedByName', header: 'Oleh', width: 180 },
          { key: 'signedAt', header: 'Waktu', width: 150, value: so => fmtDateTime(so.signedAt) },
          { key: 'remarks', header: 'Catatan', width: 300 },
          { key: 'hashKey', header: 'Hash', width: 180, code: true, value: so => (so.hashKey ? `${so.hashKey.slice(0, 16)}…` : null) },
        ]} />
    </Card>
  );
}

/** Files attached to the document (photos of the delivery note, weighing slips…). Only the file details are kept in the prototype. */
export function Attachments({ meta, onDone }: { meta: DocumentMeta; onDone: () => void }) {
  const { run, pending } = useCommand();
  const input = useRef<HTMLInputElement>(null);
  const canAdd = meta.status === 'unsigned' && !meta.isDeleted;
  return (
    <Card title="Lampiran" note={meta.attachments.length ? `${meta.attachments.length} file` : undefined}
      actions={canAdd && <>
        <input ref={input} type="file" hidden onChange={async e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && await run(() => documentController.attach(meta.id, f), `${f.name} dilampirkan`) !== null) onDone();
        }} />
        <Btn size="sm" icon="attach_file" loading={pending} onClick={() => input.current?.click()}>Tambah lampiran</Btn>
      </>}>
      {meta.attachments.length ? (
        <div className={s.files}>{meta.attachments.map(a => (
          <div key={a.id} className={s.file}>
            <Icon name="description" size={18} />
            <span className="grow">{a.fileName}</span>
            <StatusBadge status="file" tone="neutral" label={`${Math.max(1, Math.round(a.byteSize / 1024))} KB`} />
            <span className="meta">{a.uploadedByName} · {fmtDateTime(a.uploadedAt)}</span>
          </div>
        ))}</div>
      ) : <span className="meta">Belum ada lampiran.</span>}
    </Card>
  );
}

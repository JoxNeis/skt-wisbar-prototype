import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { TextArea } from 'enterract';
import { DataTable } from '@/views/components/ListGrid';
import { Card, PageHeader } from '@/views/components/layout';
import { Btn } from '@/views/components/Btn';
import { Loaded } from '@/views/components/feedback';
import { ActionsBar } from '@/views/components/DocumentParts';
import { useCommand, useQuery } from '@/views/components/hooks';
import { href } from '@/views/app/links';
import { stockReversalController, type ReversalCandidate } from '@/controllers/movement/StockReversalController';
import { fmtDateTime } from '@/utils/format';

export function StockReversalNewPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { run, pending } = useCommand();
  const { data, error } = useQuery(() => stockReversalController.candidates());
  const [picked, setPicked] = useState<number | null>(Number(params.get('document')) || null);
  const [reason, setReason] = useState('');
  const save = async () => { const id = await run(() => stockReversalController.create(picked, reason), 'Stock reversal dibuat'); if (id !== null) navigate(href.stockReversal(id)); };
  return (
    <>
      <PageHeader title="Stock reversal baru" crumbs={[{ label: 'Pergerakan stok' }, { label: 'Stock reversal', to: href.stockReversals() }, { label: 'Baru' }]}
        subtitle="Pilih dokumen stok yang sudah ditandatangani. WisBar membuat baris kebalikannya persis; setelah ditandatangani stok kembali seperti sebelum dokumen itu." />
      <div className="stack">
        <Loaded data={data} error={error}>{rows => (
          <Card title="Dokumen yang bisa di-reverse" note={`${rows.length} dokumen`} flush>
            <DataTable<ReversalCandidate> rows={rows} rowKey={x => x.headerId} label="Dokumen yang bisa di-reverse" emptyText="Tidak ada dokumen stok yang bisa di-reverse."
              selected={picked} onSelect={k => setPicked(k ? Number(k) : null)}
              columns={[
                { key: 'documentNumber', header: 'Dokumen', width: 170, render: x => <strong className="code">{x.documentNumber}</strong> },
                { key: 'typeLabel', header: 'Jenis', width: 150 },
                { key: 'summary', header: 'Ringkasan', width: 320 },
                { key: 'lineCount', header: 'Baris', width: 80, align: 'end' },
                { key: 'createdAt', header: 'Dibuat', width: 150, value: x => fmtDateTime(x.createdAt) },
              ]} />
          </Card>
        )}</Loaded>
        <Card title="Alasan">
          <TextArea label="Kenapa dokumen ini dibatalkan?" required value={reason} onChange={v => setReason(v ?? '')} autoGrow placeholder="Mis. salah bin saat put away" />
        </Card>
      </div>
      <ActionsBar>
        <Btn onClick={() => navigate(href.stockReversals())}>Batal</Btn>
        <Btn variant="primary" icon="undo" loading={pending} disabled={!picked || !reason.trim()} onClick={save}>Buat stock reversal</Btn>
      </ActionsBar>
    </>
  );
}

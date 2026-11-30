// Building blocks of the floor screens: proposal cards, room bars, progress bars and the scan task with its
// fixed steps (item label → bin → amount).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Panel, ProgressBar, TextField } from 'enterract';
import { Icon, type IconName } from './Icon';
import { Btn } from './Btn';
import { Tag } from './Tag';
import { Num, ConfirmDialog } from './fields';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { cx, fmtQty, round3 } from '@/utils/format';
import s from './flow.module.css';

/** A panel with what WisBar proposes; the person accepts or changes it (enterract Panel). */
export function ProposalShell({ icon, tone, title, sub, quantity, unit, quantityNote = 'perlu ditempatkan', rules = [], children, why, footer, focus, onFocus }: {
  icon: IconName; tone?: 'quarantine'; title: ReactNode; sub?: ReactNode; quantity?: number; unit?: string; quantityNote?: string; rules?: string[]; children?: ReactNode;
  why?: string; footer?: ReactNode; focus?: boolean; onFocus?: () => void;
}) {
  return (
    <Panel className={cx(s.proposal, focus && s.focus, tone === 'quarantine' && s.quarantine)} onMouseEnter={onFocus} onFocus={onFocus} footer={footer || undefined}
      title={
        <span className={s.pHead}>
          <span className={s.pBadge}><Icon name={icon} /></span>
          <span className="grow" style={{ minWidth: 0 }}>
            <span className={s.pTitle}>{title}</span>
            {sub && <span className="meta" style={{ display: 'block' }}>{sub}</span>}
          </span>
          {quantity !== undefined && <span style={{ textAlign: 'right' }}><span className={s.pQty}>{fmtQty(quantity, unit)}</span><span className="meta" style={{ display: 'block' }}>{quantityNote}</span></span>}
        </span>
      }>
      <div className={s.pBody}>
        {rules.length > 0 && <div className="row-wrap" style={{ gap: 6 }}>{rules.map(r => <Tag key={r} hue="neutral" icon="check">{r}</Tag>)}</div>}
        {children}
        {why && <span className={s.why}><Icon name="info" size={14} style={{ verticalAlign: -2 }} /> {why}</span>}
      </div>
    </Panel>
  );
}

/** Room left in a bin for one item (enterract ProgressBar): how full the bin is once this amount is added. */
export function RoomBar({ maximum, roomBefore, amount, unit }: { maximum: number | null; roomBefore: number | null; amount: number; unit: string }) {
  if (maximum === null || roomBefore === null) return <span className="meta">Tanpa batas designasi</span>;
  const after = round3(maximum - roomBefore + amount);
  const pct = maximum ? after / maximum : 1;
  return (
    <ProgressBar className={s.roomBar} size="sm" value={after} max={maximum || 1} showValue tone={pct > 1 ? 'danger' : pct >= 0.8 ? 'warning' : 'primary'}
      label={<span className="meta">Maks {fmtQty(maximum, unit)}</span>}
      valueText={`${fmtQty(roomBefore)} → ${fmtQty(Math.max(0, round3(roomBefore - amount)), unit)} tersisa`} />
  );
}

/** Done out of total (enterract ProgressBar). */
export function Progress({ value, total }: { value: number; total: number }) {
  const pct = total ? Math.min(100, Math.round((value / total) * 100)) : 0;
  return (
    <span className="row" style={{ gap: 6 }}>
      <ProgressBar className={s.progress} size="sm" value={pct} max={100} showValue={false} tone={pct >= 100 ? 'success' : 'primary'} aria-label={`Progres ${pct}%`} />
      <span className="meta num">{pct}%</span>
    </span>
  );
}

export function ScanStep({ n, state, label, value }: { n: number; state: 'todo' | 'now' | 'done'; label: string; value?: string }) {
  return (
    <div className={cx(s.scanStep, state === 'now' && s.scanStepNow, state === 'done' && s.scanStepDone)}>
      <span className={s.scanStepNum}>{state === 'done' ? <Icon name="check" size={14} /> : n}</span>
      <span className="grow">{label}</span>
      {value && <span className="code strong">{value}</span>}
    </div>
  );
}

/**
 * The scanner field: one code per Enter. A scanner types the code and presses Enter by itself; without a scanner
 * the code can be typed. `demo` offers the codes a scanner would read (prototype only).
 */
export function ScanField({ placeholder, autoFocus, invalid, onScan, demo }: {
  placeholder: string; autoFocus?: boolean; invalid?: boolean; onScan: (code: string) => void; demo?: Array<{ label: string; code: string }>;
}) {
  const [code, setCode] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.querySelector('input')?.focus(); }, [autoFocus, placeholder]);
  const submit = (c: string) => { const t = c.trim(); if (t) { onScan(t); setCode(''); } };
  return (
    <div className="stack-sm" ref={ref}>
      <TextField aria-label={placeholder} placeholder={placeholder} value={code} onChange={v => setCode(v ?? '')} className={cx(s.scanField, invalid && s.scanBad)}
        prefix={<Icon name="qr_code_scanner" size={20} />} autoComplete="off" enterKeyHint="go"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit(code); } }} />
      {demo && demo.length > 0 && (
        <div className={s.demo} title="Hanya di prototipe: mengisi kode seperti hasil scan">
          <span>Simulasi scan:</span>
          {demo.map(d => <Btn key={d.code} size="sm" variant="ghost" onClick={() => submit(d.code)}>{d.label}</Btn>)}
        </div>
      )}
    </div>
  );
}

export interface ScanResult { label: string; binCode: string; amount: number; palletCount: number | null }

/**
 * One move at one bin, always in the same fixed steps: 1. scan the item label, 2. scan the bin, 3. type the amount.
 * A scan that belongs to another step is refused with a hint. `less` says what an amount under the plan means:
 * 'partial' (put away: the rest is planned again) or 'short' (picking: the bin held less).
 */
export function ScanTask({ binCode, place, badge, itemCode, itemName, batchCode, amount, unit, verb, less, demoLabel, first, busy, pallet, onConfirm, onCannot, cannotLabel = 'Bin tidak bisa dipakai' }: {
  binCode: string; place: string; badge?: ReactNode; itemCode: string; itemName: string; batchCode: string; amount: number; unit: string; verb: string;
  less: 'partial' | 'short'; demoLabel?: string; first?: boolean; busy?: boolean; pallet?: boolean;
  onConfirm: (scan: ScanResult) => void; onCannot?: (reason: string) => void; cannotLabel?: string;
}) {
  const [label, setLabel] = useState<string | null>(null);
  const [bin, setBin] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [qty, setQty] = useState<number | null>(null);
  const [pallets, setPallets] = useState<number | null>(null);
  const [cannot, setCannot] = useState(false);
  const qtyRef = useRef<HTMLDivElement>(null);
  const step = !label ? 1 : !bin ? 2 : 3;
  useEffect(() => { if (step === 3) qtyRef.current?.querySelector('input')?.focus(); }, [step]);

  const isLabel = (code: string) => { const l = BarcodeManager.parseBoxLabel(code); return !!l && BarcodeManager.labelMatches(l, itemCode, batchCode); };
  const onScan = (code: string) => {
    if (step === 1) {
      if (isLabel(code)) { setLabel(code); setProblem(null); }
      else if (BarcodeManager.sameBin(code, binCode)) setProblem(`Itu barcode bin. Langkah 1 adalah scan label item ${batchCode}.`);
      else setProblem(`${code} bukan label ${itemCode} batch ${batchCode}.`);
    } else if (step === 2) {
      if (BarcodeManager.sameBin(code, binCode)) { setBin(code); setProblem(null); }
      else if (isLabel(code)) setProblem(`Label item sudah di-scan. Langkah 2 adalah scan bin ${binCode}.`);
      else setProblem(`Bin ${code} salah: barang ini untuk bin ${binCode}.`);
    }
  };
  const n = qty ?? 0;
  const qtyBad = !(n > 0) || round3(n) > amount;
  const rest = round3(amount - n);
  const ready = step === 3 && !qtyBad;
  const confirm = () => { if (ready) onConfirm({ label: label!, binCode: bin!, amount: round3(n), palletCount: pallets }); };
  const reset = () => { setLabel(null); setBin(null); setQty(null); setPallets(null); setProblem(null); };

  return (
    <div className={cx(s.task, step === 3 && s.ok)}>
      <div className={s.taskRow}>
        <div><div className="meta">{place}</div><div className={s.binBig}>{binCode}</div></div>
        {badge}
      </div>
      <div className={s.taskRow}>
        <span>{itemName}<div className="meta code">{itemCode} · {batchCode}</div></span>
        <span style={{ textAlign: 'right' }}><strong className="num" style={{ fontSize: 18 }}>{fmtQty(amount, unit)}</strong><div className="meta">rencana</div></span>
      </div>
      <div className={s.scanSteps}>
        <ScanStep n={1} state={label ? 'done' : 'now'} label={label ? 'Label item' : `Scan label item (${batchCode})`} value={label ? batchCode : undefined} />
        <ScanStep n={2} state={bin ? 'done' : step === 2 ? 'now' : 'todo'} label={bin ? 'Bin' : `Scan bin ${binCode}`} value={bin ? binCode : undefined} />
        <ScanStep n={3} state={ready ? 'done' : step === 3 ? 'now' : 'todo'} label="Isi jumlah" value={ready ? fmtQty(n, unit) : undefined} />
      </div>
      {step < 3 && (
        <ScanField autoFocus={first || step === 2} invalid={!!problem} placeholder={step === 1 ? 'Scan label item' : `Scan bin ${binCode}`} onScan={onScan}
          demo={step === 1 ? (demoLabel ? [{ label: 'Label item', code: demoLabel }] : []) : [{ label: `Bin ${binCode}`, code: binCode }]} />
      )}
      {problem && <Alert tone="error" title={problem} />}
      <div ref={qtyRef} className="stack-sm">
        <Num className={s.qtyField} label={`Langkah 3: jumlah ${verb.toLowerCase()} (${unit})`} value={qty} onChange={v => setQty(v)} disabled={step < 3} min={0}
          helpText={step < 3 ? 'Scan label item dan bin dulu' : n > 0 && rest > 0 ? (less === 'partial' ? `${fmtQty(rest, unit)} direncanakan ulang ke bin lain` : `Kurang ${fmtQty(rest, unit)}: kekurangan dicatat`) : `Maksimal ${fmtQty(amount, unit)}`}
          error={step === 3 && qty !== null && qtyBad ? `Lebih dari 0 dan maksimal ${fmtQty(amount, unit)}` : undefined}
          onKeyDown={e => { if (e.key === 'Enter') confirm(); }} />
        {pallet && step === 3 && <Num label="Jumlah pallet (opsional)" precision={0} min={0} value={pallets} onChange={v => setPallets(v)} />}
      </div>
      <div className="row-wrap" style={{ gap: 8, justifyContent: 'flex-end' }}>
        {(label || bin) && <Btn variant="ghost" icon="restart_alt" onClick={reset}>Scan ulang</Btn>}
        {onCannot && step < 3 && <Btn variant="ghost" icon="block" onClick={() => setCannot(true)}>{cannotLabel}</Btn>}
        <Btn variant="primary" icon="check" disabled={!ready} loading={busy && ready} onClick={confirm}>{verb} {fmtQty(ready ? n : 0, unit)}</Btn>
      </div>
      {onCannot && (
        <ConfirmDialog open={cannot} title={`${binCode}: ${cannotLabel.toLowerCase()}?`} confirmLabel="Lewati bin ini" tone="danger" onClose={() => setCannot(false)}
          onConfirm={r => { setCannot(false); onCannot(r); }} reason={{ label: 'Apa masalahnya?', required: true }}>
          <p>Rencana untuk bin ini dibatalkan (tetap tercatat di riwayat). Rencanakan bin lain di halaman plotting.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}

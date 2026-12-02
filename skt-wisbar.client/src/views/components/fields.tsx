// enterract form controls with Indonesian defaults.
import { useState, type ReactNode } from 'react';
import { ComboBox, ConfirmDialog as ErpConfirmDialog, Dialog, NumberField, SearchField, Select, TextArea, type ComboBoxProps, type NumberFieldProps, type SearchFieldProps, type SelectProps } from 'enterract';
import { Btn } from './Btn';

type Key = string | number;

export function Choice<K extends Key = string>(props: SelectProps<K>) {
  return <Select<K> placeholder="Pilih…" emptyText="Tidak ada pilihan" {...props} />;
}

export function Pick<K extends Key = string>(props: ComboBoxProps<K>) {
  return <ComboBox<K> match="contains" emptyText="Tidak ada yang cocok" placeholder="Ketik untuk mencari…" {...props} />;
}

const NUMBER_MESSAGES = {
  invalid: 'Masukkan angka yang valid',
  precision: (p: number) => (p === 0 ? 'Masukkan bilangan bulat' : `Paling banyak ${p} angka desimal`),
  min: (min: string) => `Minimal ${min}`,
  max: (max: string) => `Maksimal ${max}`,
};

export function Num(props: NumberFieldProps) {
  return <NumberField precision={3} messages={NUMBER_MESSAGES} {...props} />;
}

/** The search box above a list. */
export function Search(props: SearchFieldProps) {
  return <SearchField label="Cari" placeholder="Cari…" clearLabel="Hapus pencarian" debounce={150} {...props} />;
}

/**
 * Confirmation in Indonesian. A plain confirmation is enterract's ConfirmDialog. With `reason`, a text box is
 * shown and the confirm button waits until it is filled (when required): enterract's own reason prompt
 * validates in English, so that case (and content other than text) is built from Dialog + TextArea.
 */
export function ConfirmDialog({ open, title, children, confirmLabel = 'Ya, lanjutkan', tone = 'primary', reason, busy, onConfirm, onClose }: {
  open: boolean; title: ReactNode; children?: ReactNode; confirmLabel?: string; tone?: 'primary' | 'danger';
  reason?: { label: string; required?: boolean; placeholder?: string }; busy?: boolean; onConfirm: (reason: string) => void; onClose: () => void;
}) {
  // enterract shows the message as one paragraph: text goes there; richer content (a picker…) uses the Dialog version
  if (!reason && (typeof children === 'string' || children === undefined)) {
    return <ErpConfirmDialog open={open} title={title} message={children} confirmLabel={confirmLabel} cancelLabel="Batal" tone={tone === 'danger' ? 'danger' : 'default'}
      onConfirm={() => onConfirm('')} onCancel={onClose} />;
  }
  return <ReasonDialog open={open} title={title} confirmLabel={confirmLabel} tone={tone} reason={reason} busy={busy} onConfirm={onConfirm} onClose={onClose}>{children}</ReasonDialog>;
}

function ReasonDialog({ open, title, children, confirmLabel, tone, reason, busy, onConfirm, onClose }: {
  open: boolean; title: ReactNode; children?: ReactNode; confirmLabel: string; tone: 'primary' | 'danger';
  reason?: { label: string; required?: boolean; placeholder?: string }; busy?: boolean; onConfirm: (reason: string) => void; onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  const missing = !!reason?.required && !text.trim();
  const close = () => { setText(''); setTouched(false); onClose(); };
  return (
    <Dialog open={open} onClose={close} title={title} size="sm"
      footer={<>
        <Btn onClick={close}>Batal</Btn>
        <Btn variant={tone} loading={busy} onClick={() => { setTouched(true); if (!missing) { onConfirm(text.trim()); setText(''); setTouched(false); } }}>{confirmLabel}</Btn>
      </>}>
      <div className="stack">
        {children}
        {reason && <TextArea label={reason.label} required={reason.required} value={text} onChange={v => setText(v ?? '')} placeholder={reason.placeholder} autoGrow
          error={touched && missing ? 'Wajib diisi' : undefined} />}
      </div>
    </Dialog>
  );
}

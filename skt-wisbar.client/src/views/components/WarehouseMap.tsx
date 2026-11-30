import { useMemo } from 'react';
import { Icon } from './Icon';
import { statusLook } from './status';
import { cx, fmtQty, naturalCompare } from '@/utils/format';
import type { BinView, FillState } from '@/controllers/inventory/InventoryController';
import s from './map.module.css';
import { FILL_LEGEND, type MapLayer } from './mapLegend';

export type { MapLayer };

const FILL_BAR: Record<FillState, string> = {
  empty: 'transparent', room: 'var(--success-solid)', nearly: 'var(--warning-solid)', full: 'var(--danger-solid)', over: '#fff', nolimit: 'var(--info-solid)', inactive: 'transparent',
};

function tileClass(bin: BinView, layer: MapLayer): string {
  if (!bin.isActive) return s['f-inactive'];
  switch (layer) {
    case 'fill': return s[`f-${bin.fill}`];
    case 'type': return s[`h-${statusLook('bin', bin.type).hue}`];
    case 'expiry': return s[`h-${bin.worstExpiry === 'expired' ? 'danger' : bin.worstExpiry === 'near' ? 'warning' : bin.worstExpiry === 'ok' ? 'success' : 'neutral'}`];
    case 'activity': return s[`h-${bin.plannedIn && bin.reserved ? 'teal' : bin.plannedIn ? 'info' : bin.reserved ? 'signed' : 'neutral'}`];
  }
}

export interface WarehouseMapProps {
  bins: BinView[];
  layer?: MapLayer;
  selectedId?: number | null;
  onSelect?: (bin: BinView) => void;
  /** Bins matching a search get an amber ring; the others dim. */
  matches?: Set<number> | null;
  /** Planned bins: a ring and a tag such as "+200 kg". */
  proposed?: Record<number, string>;
  compact?: boolean;
}

/**
 * Halls → columns → positions, the way staff walk them: position 1 next to the aisle, higher positions behind.
 * Bins without a hall position (buffer, staging, quarantine) are listed below.
 */
export function WarehouseMap({ bins, layer = 'fill', selectedId, onSelect, matches, proposed, compact }: WarehouseMapProps) {
  const halls = useMemo(() => {
    const byHall = new Map<string, BinView[]>();
    for (const b of bins) {
      const k = b.hall && b.column ? b.hall : '';
      byHall.set(k, [...(byHall.get(k) ?? []), b]);
    }
    return [...byHall.entries()].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : naturalCompare(a, b)));
  }, [bins]);

  const tile = (bin: BinView | undefined, key: string) => {
    if (!bin) return <div key={key} />;
    const isMatch = matches?.has(bin.id);
    const tag = proposed?.[bin.id];
    const main = bin.designations[0]?.itemCode ?? bin.itemCodes[0];
    const title = [
      `${bin.code} · ${statusLook('bin', bin.type).label}${bin.isActive ? '' : ' · nonaktif'}`,
      bin.stockTotal ? `Stok ${fmtQty(bin.stockTotal, bin.unitCode)}` : 'Kosong',
      bin.percent !== null ? `${bin.percent}% dari maksimum designasi` : null,
      bin.designations.length ? `Designasi: ${bin.designations.map(d => `${d.itemCode} maks ${fmtQty(d.maximumAmount, d.unitCode)}`).join(', ')}` : 'Tanpa designasi',
    ].filter(Boolean).join('\n');
    return (
      <button key={key} type="button" title={title} onClick={() => onSelect?.(bin)}
        className={cx(s.tile, tileClass(bin, layer), selectedId === bin.id && s.selected, tag && s.proposed, isMatch && s.match, matches && !isMatch && !tag && s.dim)}>
        {tag && !compact && <span className={s.proposedTag}>{tag}</span>}
        <span className={s.tileCode}>{bin.code}</span>
        {tag && compact && <span className={s.proposedTag}>{tag}</span>}
        {!compact && <span className={s.tileItem}>{main ?? (bin.isActive ? '—' : 'Nonaktif')}{bin.itemCodes.length > 1 ? ` +${bin.itemCodes.length - 1}` : ''}</span>}
        {bin.percent !== null && <span className={s.tilePct}>{bin.percent}%</span>}
        <span className={s.tileIcons}>
          {!bin.isActive && <Icon name="block" size={13} title="Nonaktif" />}
          {bin.plannedIn > 0 && <Icon name="south" size={13} title="Put away direncanakan" style={{ color: 'var(--info-solid)' }} />}
          {bin.reserved > 0 && <Icon name="north" size={13} title="Dicadangkan untuk picking" style={{ color: 'var(--signed-solid)' }} />}
          {bin.worstExpiry === 'expired' && <Icon name="dangerous" size={13} title="Ada stok kedaluwarsa" style={{ color: bin.fill === 'over' ? '#fff' : 'var(--danger-solid)' }} />}
          {bin.worstExpiry === 'near' && <Icon name="hourglass_top" size={13} title="Hampir kedaluwarsa" style={{ color: 'var(--warning-solid)' }} />}
        </span>
        {bin.percent !== null && <span className={s.tileBar}><span style={{ width: `${Math.min(100, bin.percent)}%`, background: FILL_BAR[bin.fill] }} /></span>}
      </button>
    );
  };

  return (
    <div className={cx(s.wrap, compact && s.compact)}>
      {halls.map(([hall, list]) => {
        if (!hall) {
          return (
            <div key="other" className={s.hall}>
              <div className={s.hallHead}><strong>Bin lain</strong><span className="meta">Tanpa posisi hall (buffer, staging, karantina)</span></div>
              <div className="row-wrap" style={{ gap: 6, paddingTop: 10 }}>{[...list].sort((a, b) => a.sortSequence - b.sortSequence).map(b => <div key={b.id} style={{ width: compact ? 84 : 120 }}>{tile(b, String(b.id))}</div>)}</div>
            </div>
          );
        }
        const cols = [...new Set(list.map(b => b.column!))].sort(naturalCompare);
        const positions = [...new Set(list.map(b => b.position ?? ''))].sort((a, b) => naturalCompare(b, a));
        const at = (c: string, p: string) => list.find(b => b.column === c && (b.position ?? '') === p);
        return (
          <div key={hall} className={s.hall}>
            <div className={s.hallHead}><strong>Hall {hall}</strong><span className="meta">{list.length} bin · {list.filter(b => b.stockTotal > 0).length} berisi stok</span></div>
            <div className={s.rows} style={{ ['--cols' as string]: cols.length }}>
              <div className={s.posRow}><span />{cols.map(c => <span key={c} className={s.colHead}>Kolom {c}</span>)}</div>
              {positions.map(p => (
                <div key={p} className={s.posRow}>
                  <span className={s.posLabel}>{p ? `Posisi ${p}` : '—'}</span>
                  {cols.map(c => tile(at(c, p), `${c}-${p}`))}
                </div>
              ))}
              <div className={s.aisle}><span /><div className={s.aisleBar}>Lorong</div></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MapLegend({ layer, bins }: { layer: MapLayer; bins: BinView[] }) {
  const sw = (cls: string, label: string, n?: number) => <span key={label}><span className={cx(s.swatch, cls)} />{label}{n !== undefined ? ` (${n})` : ''}</span>;
  const count = (f: (b: BinView) => boolean) => bins.filter(f).length;
  if (layer === 'fill') return <div className={s.legend}>{FILL_LEGEND.map(l => sw(s[`f-${l.key}`], l.label, count(b => b.fill === l.key)))}</div>;
  if (layer === 'type') {
    return <div className={s.legend}>{(['storage', 'staging', 'buffer', 'quarantine'] as const).map(t => sw(s[`h-${statusLook('bin', t).hue}`], statusLook('bin', t).label, count(b => b.type === t)))}{sw(s['f-inactive'], 'Nonaktif', count(b => !b.isActive))}</div>;
  }
  if (layer === 'expiry') {
    return <div className={s.legend}>{sw(s['h-danger'], 'Ada yang kedaluwarsa', count(b => b.worstExpiry === 'expired'))}{sw(s['h-warning'], 'Hampir kedaluwarsa (≤ 30 hari)', count(b => b.worstExpiry === 'near'))}{sw(s['h-success'], 'Aman', count(b => b.worstExpiry === 'ok'))}{sw(s['h-neutral'], 'Kosong / tanpa kedaluwarsa', count(b => !b.worstExpiry))}</div>;
  }
  return <div className={s.legend}>{sw(s['h-info'], 'Put away direncanakan', count(b => b.plannedIn > 0 && !b.reserved))}{sw(s['h-signed'], 'Dicadangkan untuk picking', count(b => b.reserved > 0 && !b.plannedIn))}{sw(s['h-teal'], 'Keduanya', count(b => b.plannedIn > 0 && b.reserved > 0))}{sw(s['h-neutral'], 'Tidak ada rencana')}</div>;
}

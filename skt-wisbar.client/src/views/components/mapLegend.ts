import type { FillState } from '@/controllers/inventory/InventoryController';

export type MapLayer = 'fill' | 'type' | 'expiry' | 'activity';

/** Bin fill states, in legend order. Percent = stock of the designated item ÷ its designated maximum. */
export const FILL_LEGEND: Array<{ key: FillState; label: string }> = [
  { key: 'empty', label: 'Kosong' }, { key: 'room', label: 'Masih ada ruang' }, { key: 'nearly', label: 'Hampir penuh (80%+)' },
  { key: 'full', label: 'Penuh' }, { key: 'over', label: 'Melebihi batas' }, { key: 'nolimit', label: 'Ada stok, tanpa designasi' }, { key: 'inactive', label: 'Nonaktif' },
];

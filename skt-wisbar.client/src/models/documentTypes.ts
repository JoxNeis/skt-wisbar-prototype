// Which table holds each document and line type (the CTI leaf), and their names in the UI.
import type { HeaderType, LineType } from './enums';

export const HEADER_RESOURCE: Record<HeaderType, string> = {
  delivery_note: 'delivery_notes', incoming: 'incomings', put_away: 'put_aways', picking: 'pickings', handover: 'handovers',
  production_order: 'production_orders', production_return: 'production_returns', internal_transfer: 'internal_transfers',
  outbound: 'outbounds', production_reject: 'production_rejects', stock_movement: 'stock_movements',
  item_reclassification: 'item_reclassifications', stock_reversal: 'stock_reversals', production_group_usage: 'production_group_usages',
};

export const LINE_RESOURCE: Record<LineType, string> = {
  delivery_note_detail: 'delivery_note_details', incoming_detail: 'incoming_details', weighing: 'weighings', request_detail: 'request_details',
  stock_movement_detail: 'stock_movement_details', picking_detail: 'picking_details', put_away_detail: 'put_away_details',
  stock_reversal_detail: 'stock_reversal_details', handover_detail: 'handover_details', production_group_usage_detail: 'production_group_usage_details',
  production_group_reject: 'production_group_rejects', production_group_waste: 'production_group_wastes', production_group_return: 'production_group_returns',
};

/** Indonesian name of each document type (floor terms kept as staff use them). */
export const HEADER_LABEL: Record<HeaderType, string> = {
  delivery_note: 'Surat jalan', incoming: 'Incoming', put_away: 'Put away', picking: 'Picking', handover: 'Handover',
  production_order: 'Production order', production_return: 'Production return', internal_transfer: 'Internal transfer',
  outbound: 'Outbound', production_reject: 'Production reject', stock_movement: 'Pindah bin', item_reclassification: 'Reklasifikasi item',
  stock_reversal: 'Stock reversal', production_group_usage: 'Lembar harian',
};

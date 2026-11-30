// Where each document and task opens.
import type { DocumentLocation } from '@/controllers/document/DocumentController';
import type { TaskTarget } from '@/controllers/dashboard/DashboardController';
import { REQUEST_TYPES, type HeaderType, type PlottingSourceHeaderType, type RequestType } from '@/models/enums';

export const REQUEST_SLUG: Record<RequestType, string> = {
  production_order: 'production-orders', production_return: 'production-returns', production_reject: 'production-rejects',
  internal_transfer: 'internal-transfers', outbound: 'outbounds',
};

export const requestTypeOfSlug = (slug: string | undefined): RequestType | null => REQUEST_TYPES.find(t => REQUEST_SLUG[t] === slug) ?? null;

export const href = {
  deliveryNotes: () => '/inbound/delivery-notes',
  deliveryNote: (id: number | 'new') => `/inbound/delivery-notes/${id}`,
  incomings: () => '/inbound/incomings',
  incoming: (id: number) => `/inbound/incomings/${id}`,
  receive: (deliveryNoteId: number) => `/inbound/incomings/new/${deliveryNoteId}`,
  plottings: () => '/inbound/plottings',
  plotting: (type: PlottingSourceHeaderType, id: number) => `/inbound/plottings/${type}/${id}`,
  putAways: () => '/inbound/put-aways',
  putAway: (type: PlottingSourceHeaderType, id: number) => `/inbound/put-aways/${type}/${id}`,
  requests: (type: RequestType) => `/requests/${REQUEST_SLUG[type]}`,
  request: (type: RequestType, id: number | 'new') => `/requests/${REQUEST_SLUG[type]}/${id}`,
  requestEdit: (type: RequestType, id: number) => `/requests/${REQUEST_SLUG[type]}/${id}/edit`,
  daySheet: (productionId?: number, date?: string) => `/production/day-sheet${productionId ? `?production=${productionId}${date ? `&date=${date}` : ''}` : ''}`,
  stockMovements: () => '/movements/stock-movements',
  stockMovement: (id: number) => `/movements/stock-movements/${id}`,
  reclassifications: () => '/movements/reclassifications',
  reclassification: (id: number | 'new') => `/movements/reclassifications/${id}`,
  stockReversals: () => '/movements/stock-reversals',
  stockReversal: (id: number | 'new') => `/movements/stock-reversals/${id}`,
  stockReversalOf: (headerId: number) => `/movements/stock-reversals/new?document=${headerId}`,
  /** Any document by id: the page finds out where it is shown. */
  document: (id: number) => `/documents/${id}`,
  map: (warehouseId?: number, binCode?: string) => `/inventory/map${warehouseId ? `?warehouse=${warehouseId}${binCode ? `&bin=${encodeURIComponent(binCode)}` : ''}` : ''}`,
  stock: (q?: string) => `/inventory/stock${q ? `?q=${encodeURIComponent(q)}` : ''}`,
};

/** Documents that have a page of their own; the others are shown on the page of their parent. */
const DIRECT: Partial<Record<HeaderType, (id: number) => string>> = {
  delivery_note: href.deliveryNote, incoming: href.incoming, stock_movement: href.stockMovement,
  item_reclassification: href.reclassification, stock_reversal: href.stockReversal,
  production_order: id => href.request('production_order', id), production_return: id => href.request('production_return', id),
  production_reject: id => href.request('production_reject', id), internal_transfer: id => href.request('internal_transfer', id),
  outbound: id => href.request('outbound', id),
};

export function documentHref(type: HeaderType, id: number): string {
  return DIRECT[type]?.(id) ?? href.document(id);
}

export function locationHref(at: DocumentLocation): string {
  if (at.sourceType && at.sourceId) return href.putAway(at.sourceType, at.sourceId);
  if (at.requestType && at.requestId) return href.request(at.requestType, at.requestId);
  if (at.productionId) return href.daySheet(at.productionId, at.date);
  return documentHref(at.type, at.id);
}

export function targetHref(t: TaskTarget): string {
  switch (t.kind) {
    case 'document': return documentHref(t.type!, t.id!);
    case 'plotting': return href.plotting(t.sourceType!, t.id!);
    case 'put_away': return href.putAway(t.sourceType!, t.id!);
    case 'incoming_new': return href.receive(t.id!);
    case 'day_sheet': return href.daySheet(t.productionId, t.date);
  }
}

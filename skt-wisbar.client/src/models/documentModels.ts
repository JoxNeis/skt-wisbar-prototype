// The model class of each document type (the CTI leaf of transaction_headers).
import type { HeaderType } from './enums';
import type { TransactionHeader } from './entities/document/TransactionHeader';
import { DeliveryNote } from './entities/inbound/DeliveryNote';
import { Incoming } from './entities/inbound/Incoming';
import { PutAway } from './entities/stock/PutAway';
import { Picking } from './entities/stock/Picking';
import { Handover } from './entities/request/Handover';
import { ProductionOrder } from './entities/request/ProductionOrder';
import { ProductionReturn } from './entities/request/ProductionReturn';
import { InternalTransfer } from './entities/request/InternalTransfer';
import { Outbound } from './entities/request/Outbound';
import { ProductionReject } from './entities/request/ProductionReject';
import { StockMovement } from './entities/stock/StockMovement';
import { ItemReclassification } from './entities/stock/ItemReclassification';
import { StockReversal } from './entities/stock/StockReversal';
import { ProductionGroupUsage } from './entities/production/ProductionGroupUsage';

export type HeaderModelClass = (new () => TransactionHeader) & { readonly resource: string; readonly name: string };

export const HEADER_MODEL: Record<HeaderType, HeaderModelClass> = {
  delivery_note: DeliveryNote, incoming: Incoming, put_away: PutAway, picking: Picking, handover: Handover,
  production_order: ProductionOrder, production_return: ProductionReturn, internal_transfer: InternalTransfer, outbound: Outbound,
  production_reject: ProductionReject, stock_movement: StockMovement, item_reclassification: ItemReclassification,
  stock_reversal: StockReversal, production_group_usage: ProductionGroupUsage,
};

/** Whether the document's own table carries active_key (the "one active … per …" rules). */
export function hasActiveKey(type: HeaderType): boolean {
  return 'activeKey' in new HEADER_MODEL[type]();
}

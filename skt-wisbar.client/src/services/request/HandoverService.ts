// Handover: picked material passed to the receiver, with the amount that actually changed hands per picked line.
// No stock effect. To a warehouse, the lines are then plotted and put away there; an outbound goes to the
// driver with a delivery note issued by us.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { requestProgressService, type RequestProgress } from './RequestProgressService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog, Person } from '@/services/reference/Catalog';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { Handover } from '@/models/entities/request/Handover';
import { HandoverDetail } from '@/models/entities/request/HandoverDetail';
import { Picking } from '@/models/entities/stock/Picking';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { DeliveryNote } from '@/models/entities/inbound/DeliveryNote';
import { DeliveryNoteDetail } from '@/models/entities/inbound/DeliveryNoteDetail';
import type { Request } from '@/models/entities/request/Request';
import type { Outbound } from '@/models/entities/request/Outbound';
import type { ProductionOrder } from '@/models/entities/request/ProductionOrder';
import type { ProductionReturn } from '@/models/entities/request/ProductionReturn';
import type { InternalTransfer } from '@/models/entities/request/InternalTransfer';
import type { ProductionReject } from '@/models/entities/request/ProductionReject';
import { sum } from '@/utils/format';

export interface HandoverDue {
  pickingId: number;
  pickingNumber: string;
  warehouseId: number;
  warehouseCode: string;
  isOutbound: boolean;
  toWarehouseId: number | null;
  toLabel: string;
  receivers: Array<{ id: number; name: string }>;
  defaultHandedBy: number;
  givers: Array<{ id: number; name: string }>;
  lines: Array<{ pickingDetailId: number; batchCode: string; itemCode: string; itemName: string; picked: number; unitCode: string; demoLabel: string }>;
}

export interface HandoverView {
  handover: Handover;
  meta: DocumentMeta;
  fromLabel: string;
  toLabel: string;
  handedByName: string;
  receiverLabel: string;
  deliveryNote: { id: number; documentNumber: string; status: string } | null;
  lines: Array<{ id: number; batchCode: string; itemName: string; picked: number; amount: number; unitCode: string; remarks: string | null; plotted: number; putAway: number }>;
}

export interface HandoverInput {
  pickingId: number;
  handedBy: number;
  receivedBy: number | null;
  receiverName: string | null;
  vehiclePlateNumber: string | null;
  estimatedArrivalDate: string | null;
  serviceName: string | null;
  remarks: string | null;
  lines: Array<{ pickingDetailId: number; amount: number; remarks: string | null }>;
}

export class HandoverService extends BaseService {
  /** Where the material goes, by request type. */
  destination(request: Request, c: Catalog): { toWarehouseId: number | null; receiverJobdesks: string[] } {
    switch (request.transactionHeaderType) {
      case 'production_order': return { toWarehouseId: c.productionWarehouse((request as ProductionOrder).productionId, 'staging')?.id ?? null, receiverJobdesks: ['STG-STF', 'LPU'] };
      case 'production_return': return { toWarehouseId: c.productionWarehouse((request as ProductionReturn).productionId, 'return')?.id ?? null, receiverJobdesks: ['STG-STF', 'WH-STF'] };
      case 'internal_transfer': return { toWarehouseId: (request as InternalTransfer).toWarehouseId, receiverJobdesks: ['WH-STF', 'WH-ADM'] };
      case 'production_reject': return { toWarehouseId: (request as ProductionReject).toWarehouseId, receiverJobdesks: ['WH-STF', 'WH-ADM'] };
      default: return { toWarehouseId: null, receiverJobdesks: [] };
    }
  }

  private people(c: Catalog, codes: string[], locationId: number): Person[] {
    const seen = new Map<number, Person>();
    for (const code of codes) for (const p of c.employeesWithJobdesk(code, locationId, this.today())) seen.set(p.id, p);
    return [...seen.values()];
  }

  async due(progress: RequestProgress, c: Catalog): Promise<HandoverDue[]> {
    const r = progress.request;
    if (r.requestStatus === 'cancelled') return [];
    const signed = progress.pickings.filter(p => p.isSigned && !p.isDeleted && !progress.handovers.some(h => h.pickingId === p.id && h.activeKey === 1 && !h.isDeleted));
    const invs = await this.data.list(WarehouseBinInventory, { id: progress.pickingLines.map(l => l.warehouseBinInventoryId) });
    const dest = this.destination(r, c);
    return signed.map(p => {
      const lines = progress.pickingLines.filter(l => l.pickingId === p.id && l.activeKey === 1);
      return {
        pickingId: p.id, pickingNumber: p.documentNumber, warehouseId: p.fromWarehouseId, warehouseCode: c.warehouse(p.fromWarehouseId)?.code ?? '',
        isOutbound: r.transactionHeaderType === 'outbound', toWarehouseId: dest.toWarehouseId,
        toLabel: r.transactionHeaderType === 'outbound' ? c.orgName((r as Outbound).toOrganizationId) : c.warehouseLabel(dest.toWarehouseId),
        receivers: this.people(c, dest.receiverJobdesks, r.locationId).map(x => ({ id: x.id, name: x.name })),
        givers: this.people(c, ['WH-STF', 'WH-ADM'], r.locationId).map(x => ({ id: x.id, name: x.name })),
        defaultHandedBy: lines[0]?.movedBy ?? this.actorId(),
        lines: lines.map(l => {
          const batch = c.batch(invs.find(i => i.id === l.warehouseBinInventoryId)?.batchId);
          const item = c.item(batch?.itemId);
          return {
            pickingDetailId: l.id, batchCode: batch?.batchCode ?? '', itemCode: item?.code ?? '', itemName: item?.name ?? '', picked: l.amount, unitCode: c.baseUnitCode(item?.id),
            demoLabel: BarcodeManager.formatBoxLabel(item?.code ?? '', batch?.batchCode ?? '', batch?.productionDate ?? null, 1, l.amount, c.baseUnitCode(item?.id)),
          };
        }),
      };
    });
  }

  async views(progress: RequestProgress, c: Catalog): Promise<HandoverView[]> {
    const out: HandoverView[] = [];
    const invs = await this.data.list(WarehouseBinInventory, { id: progress.pickingLines.map(l => l.warehouseBinInventoryId) });
    const plottings = progress.plottings;
    for (const h of progress.handovers.filter(x => !x.isDeleted)) {
      const dn = h.deliveryNoteId ? await this.data.find(DeliveryNote, h.deliveryNoteId) : null;
      out.push({
        handover: h, meta: await documentService.meta(h, c), fromLabel: c.warehouseLabel(h.fromWarehouseId),
        toLabel: h.isOutbound ? c.orgName((progress.request as Outbound).toOrganizationId) : c.warehouseLabel(h.toWarehouseId),
        handedByName: c.personName(h.handedBy), receiverLabel: h.isOutbound ? `${h.receiverName ?? '—'} (sopir)` : c.personName(h.receivedBy),
        deliveryNote: dn ? { id: dn.id, documentNumber: dn.documentNumber, status: dn.status } : null,
        lines: progress.handoverLines.filter(l => l.handoverId === h.id && !l.isDeleted).map(l => {
          const pick = progress.pickingLines.find(p => p.id === l.pickingDetailId);
          const batch = c.batch(invs.find(i => i.id === pick?.warehouseBinInventoryId)?.batchId);
          const own = plottings.filter(p => p.sourceTransactionId === l.id);
          return {
            id: l.id, batchCode: batch?.batchCode ?? '', itemName: c.item(batch?.itemId)?.name ?? '', picked: pick?.amount ?? 0, amount: l.amount,
            unitCode: c.unitCode(l.unitOfMeasurementId), remarks: l.remarks, plotted: sum(own.filter(p => p.status !== 'cancelled'), p => p.amount), putAway: sum(own.filter(p => p.status === 'put_away'), p => p.amount),
          };
        }),
      });
    }
    return out;
  }

  /** Creates the handover draft (and, for an outbound, our delivery note to the receiver). */
  async create(input: HandoverInput): Promise<number> {
    await this.requirePermission('handover.manage');
    const c = await catalogService.load();
    const picking = await this.data.get(Picking, input.pickingId);
    if (!picking.isSigned) throw new AppError('Handover.Picking.NotSigned');
    const active = (await this.data.list(Handover, { picking_id: picking.id })).find(h => h.activeKey === 1 && !h.isDeleted);
    if (active) throw new AppError('Picking.AlreadyHandedOver');
    const request = await documentService.typed<Request>(picking.requestId);
    const pickLines = (await this.data.list(PickingDetail, { picking_id: picking.id })).filter(l => l.activeKey === 1);
    const invs = await this.data.list(WarehouseBinInventory, { id: pickLines.map(l => l.warehouseBinInventoryId) });
    const isOutbound = request.transactionHeaderType === 'outbound';
    const dest = this.destination(request, c);
    const id = await this.data.transaction(async () => {
      let deliveryNoteId: number | null = null;
      if (isOutbound) {
        const outbound = request as Outbound;
        const dn = await documentService.createDraft(DeliveryNote.create({
          deliveryNumber: 'SJ', deliveryDate: this.today(), fromOrganizationId: request.locationId, toOrganizationId: outbound.toOrganizationId,
          vehiclePlateNumber: (input.vehiclePlateNumber ?? '').toUpperCase(), estimatedArrivalDate: input.estimatedArrivalDate ?? this.today(), serviceName: input.serviceName ?? '',
          remarks: `Outbound ${request.documentNumber}`,
        }));
        await this.data.update(dn, { deliveryNumber: dn.documentNumber });
        for (const l of input.lines) {
          const pick = pickLines.find(p => p.id === l.pickingDetailId)!;
          const batch = c.batch(invs.find(i => i.id === pick.warehouseBinInventoryId)?.batchId)!;
          await documentService.addLine(dn, DeliveryNoteDetail.create({ deliveryNoteId: dn.id, itemId: batch.itemId, batchId: batch.id, amount: l.amount, unitOfMeasurementId: c.item(batch.itemId)!.unitOfMeasurementId }));
        }
        deliveryNoteId = dn.id;
      }
      const ho = Handover.create({
        requestId: request.id, requestType: request.transactionHeaderType as Handover['requestType'], pickingId: picking.id, fromWarehouseId: picking.fromWarehouseId,
        toWarehouseId: isOutbound ? null : dest.toWarehouseId, handedBy: input.handedBy, receivedBy: isOutbound ? null : input.receivedBy,
        receiverName: isOutbound ? input.receiverName : null, deliveryNoteId, handedOverAt: this.now(), remarks: input.remarks,
      });
      const saved = await documentService.createDraft(ho);
      for (const l of input.lines) {
        const pick = pickLines.find(p => p.id === l.pickingDetailId);
        if (!pick) throw new AppError('HandoverDetail.PickingDetailId.InvalidId');
        if (l.amount > pick.amount + 1e-9) throw new AppError('Handover.Amount.MoreThanPicked');
        const batch = c.batch(invs.find(i => i.id === pick.warehouseBinInventoryId)?.batchId)!;
        await documentService.addLine(saved, HandoverDetail.create({
          handoverId: saved.id, pickingId: picking.id, pickingDetailId: pick.id, amount: l.amount, unitOfMeasurementId: c.item(batch.itemId)!.unitOfMeasurementId, baseAmount: l.amount, remarks: l.remarks,
        }));
      }
      return saved.id;
    });
    return id;
  }

  async updateLine(lineId: number, amount: number, remarks: string | null) {
    const line = await this.data.get(HandoverDetail, lineId);
    const ho = await this.data.get(Handover, line.handoverId);
    documentService.assertDraft(ho);
    const pick = await this.data.get(PickingDetail, line.pickingDetailId);
    if (amount > pick.amount + 1e-9) throw new AppError('Handover.Amount.MoreThanPicked');
    await this.data.update(line, { amount, baseAmount: amount, remarks });
  }

  async beforeSign(id: number) {
    const ho = await this.data.get(Handover, id);
    ValidationManager.assertValid(ho);
    const lines = await this.data.list(HandoverDetail, { handover_id: id });
    ValidationManager.assert(lines.length > 0, 'Document.NoLines');
    if (ho.isOutbound && ho.deliveryNoteId) {
      const dn = await this.data.get(DeliveryNote, ho.deliveryNoteId);
      if (!dn.isSigned) throw new AppError('DeliveryNote.NotSigned');
    }
  }

  async afterSign(id: number) {
    const ho = await this.data.get(Handover, id);
    await requestProgressService.refresh(ho.requestId);
  }
}

export const handoverService = new HandoverService();

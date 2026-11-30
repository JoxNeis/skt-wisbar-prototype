// Requests: production order, production return, internal transfer, outbound and production reject. Every
// type follows request → allocation → picking → handover → plotting → put away (outbound stops at handover).
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { requestProgressService, type LineProgress } from './RequestProgressService';
import { allocationService, type AllocationProposal, type AllocationView } from './AllocationService';
import { pickingService, type PickingView } from './PickingService';
import { handoverService, type HandoverDue, type HandoverView } from './HandoverService';
import { stockService } from '@/services/stock/StockService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import type { ScanTaskView } from '@/services/inbound/PutAwayService';
import { permissionService } from '@/services/authentication/PermissionService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { Request } from '@/models/entities/request/Request';
import { RequestDetail } from '@/models/entities/request/RequestDetail';
import { ProductionOrder } from '@/models/entities/request/ProductionOrder';
import { ProductionReturn } from '@/models/entities/request/ProductionReturn';
import { InternalTransfer } from '@/models/entities/request/InternalTransfer';
import { Outbound } from '@/models/entities/request/Outbound';
import { ProductionReject } from '@/models/entities/request/ProductionReject';
import { Allocation } from '@/models/entities/stock/Allocation';
import { EmployeeJobdesk } from '@/models/entities/account/EmployeeJobdesk';
import { JobdeskOrderableItem } from '@/models/entities/account/JobdeskOrderableItem';
import type { RequestStatus, RequestType, StorageType, DocumentStatus } from '@/models/enums';
import { HEADER_LABEL } from '@/models/documentTypes';
import type { PermissionCode } from '@/models/PermissionCode';

export const REQUEST_PERMISSION: Record<RequestType, PermissionCode> = {
  production_order: 'production_order.manage', production_return: 'production_return.manage', internal_transfer: 'internal_transfer.manage',
  outbound: 'outbound.manage', production_reject: 'production_reject.manage',
};

const REQUEST_MODEL = { production_order: ProductionOrder, production_return: ProductionReturn, internal_transfer: InternalTransfer, outbound: Outbound, production_reject: ProductionReject };

export interface RequestRow {
  id: number;
  type: RequestType;
  documentNumber: string;
  status: DocumentStatus;
  requestStatus: RequestStatus;
  fromLabel: string;
  toLabel: string;
  productionName: string | null;
  productionDate: string | null;
  lineCount: number;
  progress: number;
  nextStep: string;
  createdAt: string | null;
  createdByName: string;
}

export interface RequestLineView extends LineProgress {
  id: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  batchId: number | null;
  batchCode: string | null;
  expiryDate: string | null;
  amount: number;
  unitCode: string;
  baseUnitCode: string;
  remarks: string | null;
}

export interface RequestFull {
  request: Request;
  type: RequestType;
  meta: DocumentMeta;
  fromLabel: string;
  toLabel: string;
  productionName: string | null;
  productionDate: string | null;
  lines: RequestLineView[];
  allocations: AllocationView[];
  proposals: AllocationProposal[];
  pickTasks: ScanTaskView[];
  pickings: PickingView[];
  handoversDue: HandoverDue[];
  handovers: HandoverView[];
  permissions: { allocate: boolean; pick: boolean; handover: boolean; plot: boolean; edit: boolean };
  canCancel: boolean;
  canComplete: boolean;
}

export interface RequestInput {
  type: RequestType;
  productionId: number | null;
  productionDate: string | null;
  requiredAt: string | null;
  fromWarehouseId: number | null;
  toWarehouseId: number | null;
  toOrganizationId: number | null;
  fromStorageType: StorageType | null;
  remarks: string | null;
  lines: Array<{ itemId: number; batchId: number | null; amount: number; unitOfMeasurementId: number; remarks: string | null }>;
}

export class RequestService extends BaseService {
  labels(r: Request, c: Catalog): { fromLabel: string; toLabel: string; productionName: string | null; productionDate: string | null } {
    switch (r.transactionHeaderType) {
      case 'production_order': {
        const po = r as ProductionOrder;
        return { fromLabel: 'Gudang utama', toLabel: c.warehouseLabel(c.productionWarehouse(po.productionId, 'staging')?.id), productionName: c.productions.get(po.productionId)?.name ?? null, productionDate: po.productionDate };
      }
      case 'production_return': {
        const pr = r as ProductionReturn;
        return { fromLabel: c.warehouseLabel(pr.fromWarehouseId), toLabel: c.warehouseLabel(c.productionWarehouse(pr.productionId, 'return')?.id), productionName: c.productions.get(pr.productionId)?.name ?? null, productionDate: pr.productionDate };
      }
      case 'internal_transfer': {
        const it = r as InternalTransfer;
        return { fromLabel: c.warehouseLabel(it.fromWarehouseId), toLabel: c.warehouseLabel(it.toWarehouseId), productionName: null, productionDate: null };
      }
      case 'outbound': {
        const ob = r as Outbound;
        return { fromLabel: c.warehouseLabel(ob.fromWarehouseId), toLabel: c.orgName(ob.toOrganizationId), productionName: null, productionDate: null };
      }
      default: {
        const rj = r as ProductionReject;
        return { fromLabel: c.warehouseLabel(rj.fromWarehouseId), toLabel: c.warehouseLabel(rj.toWarehouseId), productionName: c.productions.get(rj.productionId)?.name ?? null, productionDate: null };
      }
    }
  }

  private nextStep(r: Request, lines: LineProgress[], hasDraftPicking: boolean, hasHandoverDue: boolean): string {
    if (r.status === 'unsigned') return 'Menunggu tanda tangan';
    if (r.requestStatus === 'completed' || r.requestStatus === 'cancelled') return '—';
    if (lines.some(l => l.open > 0) && !lines.some(l => l.reserved > 0)) return 'Alokasi';
    if (lines.some(l => l.reserved > 0)) return 'Picking';
    if (hasDraftPicking) return 'Tanda tangan picking';
    if (hasHandoverDue) return 'Handover';
    return r.transactionHeaderType === 'outbound' ? 'Tanda tangan handover' : 'Plotting & put away';
  }

  async list(type: RequestType): Promise<RequestRow[]> {
    const c = await catalogService.load();
    const cls = REQUEST_MODEL[type];
    const requests = await this.data.list(cls as typeof ProductionOrder, { location_id: this.locationId() });
    const rows: RequestRow[] = [];
    for (const r of requests as Request[]) {
      const p = await requestProgressService.progress(r.id);
      const total = p.lines.reduce((a, l) => a + l.base, 0);
      const done = p.lines.reduce((a, l) => a + Math.min(l.base, l.delivered), 0);
      const hasDraftPicking = p.pickings.some(x => x.status === 'unsigned' && !x.isDeleted);
      const due = p.pickings.some(x => x.isSigned && !p.handovers.some(h => h.pickingId === x.id && h.activeKey === 1 && !h.isDeleted));
      rows.push({
        id: r.id, type, documentNumber: r.documentNumber, status: r.status, requestStatus: r.requestStatus, ...this.labels(r, c), lineCount: p.details.length,
        progress: total ? Math.round((done / total) * 100) : 0, nextStep: this.nextStep(r, p.lines, hasDraftPicking, due), createdAt: r.createdAt, createdByName: c.personName(r.createdBy),
      });
    }
    return rows.sort((a, b) => b.id - a.id);
  }

  async get(id: number, excludeInventoryIds: number[] = []): Promise<RequestFull> {
    const [c, picture, progress] = await Promise.all([catalogService.load(), stockService.picture(), requestProgressService.progress(id)]);
    const r = progress.request;
    const type = r.transactionHeaderType as RequestType;
    const has = async (code: PermissionCode) => permissionService.has(code);
    const [allocate, pickPerm, scan, handover, plot, edit] = await Promise.all([has('allocation.manage'), has('picking.manage'), has('floor.scan'), has('handover.manage'), has('plotting.manage'), has(REQUEST_PERMISSION[type])]);
    const lines: RequestLineView[] = progress.details.map(d => {
      const item = c.item(d.itemId);
      const batch = c.batch(d.batchId);
      return {
        ...progress.lines.find(l => l.requestDetailId === d.id)!, id: d.id, itemId: d.itemId, itemCode: item?.code ?? '', itemName: item?.name ?? '', batchId: d.batchId,
        batchCode: batch?.batchCode ?? null, expiryDate: batch?.expiryDate ?? null, amount: d.amount, unitCode: c.unitCode(d.unitOfMeasurementId), baseUnitCode: c.baseUnitCode(d.itemId), remarks: d.remarks,
      };
    });
    const nothingPicked = !progress.pickingLines.some(l => l.activeKey === 1);
    return {
      request: r, type, meta: await documentService.meta(r, c), ...this.labels(r, c), lines,
      allocations: allocationService.views(progress, c, picture),
      proposals: allocate ? await allocationService.proposals(progress, c, excludeInventoryIds) : [],
      pickTasks: r.isOpenForWork ? pickingService.tasks(progress, c, picture) : [],
      pickings: await pickingService.views(progress, c, picture),
      handoversDue: await handoverService.due(progress, c),
      handovers: await handoverService.views(progress, c),
      permissions: { allocate, pick: pickPerm || scan, handover, plot, edit },
      canCancel: r.isSigned && (r.requestStatus === 'open' || r.requestStatus === 'in_progress') && nothingPicked && edit,
      canComplete: r.isSigned && r.requestStatus === 'in_progress' && edit && !progress.allocations.some(a => a.status === 'reserved'),
    };
  }

  /** Items a production order may ask for: the orderable items of the creator's jobdesks at the location today. */
  async orderableItemIds(): Promise<number[]> {
    const today = this.today();
    const [held, orderable] = await Promise.all([this.data.list(EmployeeJobdesk, { employee_id: this.actorId(), location_id: this.locationId() }), this.data.list(JobdeskOrderableItem)]);
    const jobdesks = new Set(held.filter(h => h.isValidOn(today)).map(h => h.jobdeskId));
    return [...new Set(orderable.filter(o => jobdesks.has(o.jobdeskId) && o.isValidOn(today)).map(o => o.itemId))];
  }

  private build(input: RequestInput, c: Catalog): Request {
    const locationId = this.locationId();
    const atLocation = (warehouseId: number | null) => !warehouseId || c.warehouse(warehouseId)?.locationId === locationId;
    switch (input.type) {
      case 'production_order':
        return ProductionOrder.create({ productionId: input.productionId ?? 0, productionDate: input.productionDate ?? '', requiredAt: input.requiredAt, remarks: input.remarks });
      case 'production_return': {
        const staging = c.productionWarehouse(input.productionId ?? 0, 'staging');
        return ProductionReturn.create({ productionId: input.productionId ?? 0, productionDate: input.productionDate ?? this.today(), fromWarehouseId: staging?.id ?? 0, fromStorageType: 'staging', remarks: input.remarks });
      }
      case 'internal_transfer':
        if (!atLocation(input.fromWarehouseId) || !atLocation(input.toWarehouseId)) throw new AppError('Request.Warehouses.OtherLocation');
        return InternalTransfer.create({ fromWarehouseId: input.fromWarehouseId ?? 0, toWarehouseId: input.toWarehouseId ?? 0, remarks: input.remarks });
      case 'outbound':
        if (!atLocation(input.fromWarehouseId)) throw new AppError('Request.Warehouses.OtherLocation');
        return Outbound.create({ fromWarehouseId: input.fromWarehouseId ?? 0, toOrganizationId: input.toOrganizationId ?? 0, remarks: input.remarks });
      case 'production_reject': {
        const storage = input.fromStorageType ?? 'staging';
        const from = c.productionWarehouse(input.productionId ?? 0, storage);
        const quarantine = c.warehousesAt(locationId).find(w => w.warehouseType === 'quarantine');
        return ProductionReject.create({ productionId: input.productionId ?? 0, fromWarehouseId: from?.id ?? 0, fromStorageType: storage, toWarehouseId: input.toWarehouseId ?? quarantine?.id ?? 0, toWarehouseType: 'quarantine', remarks: input.remarks });
      }
    }
  }

  /** Creates a draft request, or replaces the header and lines of a draft. */
  async save(id: number | null, input: RequestInput): Promise<number> {
    await this.requirePermission(REQUEST_PERMISSION[input.type]);
    const c = await catalogService.load();
    const header = this.build(input, c);
    ValidationManager.assertValid(header);
    ValidationManager.assert(input.lines.length > 0, 'Document.NoLines');
    const orderable = input.type === 'production_order' ? await this.orderableItemIds() : [];
    const lines = input.lines.map(l => {
      const itemId = l.batchId ? c.batch(l.batchId)?.itemId ?? 0 : l.itemId;
      if (input.type === 'production_order' && !orderable.includes(itemId)) throw new AppError('Request.Item.NotOrderable', { itemId });
      const d = RequestDetail.create({ itemId, batchId: input.type === 'production_order' ? null : l.batchId, amount: l.amount, unitOfMeasurementId: l.unitOfMeasurementId, baseAmount: c.toBase(itemId, l.unitOfMeasurementId, l.amount), remarks: l.remarks, transactionHeaderType: input.type });
      ValidationManager.assertValid(d);
      return d;
    });
    return this.data.transaction(async () => {
      let doc: Request;
      if (id) {
        doc = await documentService.typed<Request>(id);
        documentService.assertDraft(doc);
        const fields = Object.fromEntries(Object.entries(header).filter(([k]) => !['id', 'uuid', 'documentNumber', 'status', 'createdBy', 'locationId', 'createdAt', 'updatedAt', 'deletedAt', 'requestStatus', 'transactionHeaderType', 'activeKey'].includes(k)));
        doc = await this.data.update(doc, fields as Partial<Record<keyof Request, unknown>>);
        for (const old of await this.data.list(RequestDetail, { request_id: id })) await this.data.remove(RequestDetail, old.id);
      } else {
        header.requestStatus = 'open';
        doc = await documentService.createDraft(header);
      }
      for (const l of lines) { l.requestId = doc.id; await documentService.addLine(doc, l); }
      return doc.id;
    });
  }

  async beforeSign(id: number) {
    const doc = await documentService.typed<Request>(id);
    ValidationManager.assertValid(doc);
    const lines = await this.data.list(RequestDetail, { request_id: id });
    ValidationManager.assert(lines.length > 0, 'Document.NoLines');
  }

  async afterSign(id: number) {
    const doc = await documentService.typed<Request>(id);
    if (doc.requestStatus !== 'open') await this.data.update(doc, { requestStatus: 'open' });
  }

  /** Drops the request: status cancelled and every unpicked allocation released. */
  async cancel(id: number, reason: string) {
    const doc = await documentService.typed<Request>(id);
    await this.requirePermission(REQUEST_PERMISSION[doc.transactionHeaderType as RequestType]);
    if (!doc.isSigned || doc.requestStatus === 'completed' || doc.requestStatus === 'cancelled') throw new AppError('Request.CannotCancel');
    await this.data.transaction(async () => {
      for (const a of await this.data.list(Allocation, { request_id: id, status: 'reserved' })) await this.data.update(a, { status: 'released' });
      await this.data.update(doc, { requestStatus: 'cancelled' });
    });
    await this.log('request.cancel', doc.transactionHeaderType, id, `Membatalkan ${HEADER_LABEL[doc.transactionHeaderType].toLowerCase()} ${doc.documentNumber}: ${reason}`);
  }

  /** Closes a request that will not be delivered in full (shortage accepted by the requester). */
  async complete(id: number, reason: string) {
    const doc = await documentService.typed<Request>(id);
    await this.requirePermission(REQUEST_PERMISSION[doc.transactionHeaderType as RequestType]);
    await this.data.update(doc, { requestStatus: 'completed' });
    await this.log('request.complete', doc.transactionHeaderType, id, `Menutup ${doc.documentNumber} dengan kekurangan: ${reason}`);
  }
}

export const requestService = new RequestService();

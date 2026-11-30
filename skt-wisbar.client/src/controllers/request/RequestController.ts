import { requestService, REQUEST_PERMISSION, type RequestFull, type RequestLineView, type RequestRow } from '@/services/request/RequestService';
import { allocationService, type AllocationProposal, type AllocationView, type InventoryOption } from '@/services/request/AllocationService';
import { pickingService, type PickingView } from '@/services/request/PickingService';
import { handoverService, type HandoverDue, type HandoverView } from '@/services/request/HandoverService';
import { parseScan, type ScanForm } from '@/controllers/inbound/PutAwayController';
import { ValidationManager as V } from '@/managers/ValidationManager';
import { AppError } from '@/managers/AppError';
import { REQUEST_TYPES, STORAGE_TYPES, type RequestType, type StorageType } from '@/models/enums';

export type { AllocationProposal, AllocationView, HandoverDue, HandoverView, InventoryOption, PickingView, RequestFull, RequestLineView, RequestRow };
export { REQUEST_PERMISSION };

export function parseRequestType(value: unknown): RequestType {
  if (!(REQUEST_TYPES as readonly string[]).includes(String(value))) throw new AppError('Request.Type.InvalidValue');
  return value as RequestType;
}

export interface RequestForm {
  productionId: unknown;
  productionDate: unknown;
  requiredAt: unknown;
  fromWarehouseId: unknown;
  toWarehouseId: unknown;
  toOrganizationId: unknown;
  fromStorageType: unknown;
  remarks: unknown;
  lines: Array<{ itemId: unknown; batchId: unknown; amount: unknown; unitOfMeasurementId: unknown; remarks: unknown }>;
}

export class RequestController {
  list(type: unknown): Promise<RequestRow[]> {
    return requestService.list(parseRequestType(type));
  }

  get(id: unknown, excludeInventoryIds: number[] = []): Promise<RequestFull> {
    return requestService.get(V.parseId(id, 'id'), excludeInventoryIds);
  }

  orderableItemIds(): Promise<number[]> {
    return requestService.orderableItemIds();
  }

  save(type: unknown, id: unknown, form: RequestForm): Promise<number> {
    const storage = V.parseText(form.fromStorageType);
    return requestService.save(V.parseOptionalId(id, 'id'), {
      type: parseRequestType(type), productionId: V.parseOptionalId(form.productionId, 'productionId'), productionDate: V.parseOptionalDate(form.productionDate, 'productionDate'),
      requiredAt: V.parseText(form.requiredAt), fromWarehouseId: V.parseOptionalId(form.fromWarehouseId, 'fromWarehouseId'), toWarehouseId: V.parseOptionalId(form.toWarehouseId, 'toWarehouseId'),
      toOrganizationId: V.parseOptionalId(form.toOrganizationId, 'toOrganizationId'),
      fromStorageType: storage && (STORAGE_TYPES as readonly string[]).includes(storage) ? (storage as StorageType) : null, remarks: V.parseText(form.remarks),
      lines: form.lines.map(l => ({ itemId: V.parseId(l.itemId, 'itemId'), batchId: V.parseOptionalId(l.batchId, 'batchId'), amount: V.parseNumber(l.amount, 'amount'), unitOfMeasurementId: V.parseId(l.unitOfMeasurementId, 'unitOfMeasurementId'), remarks: V.parseText(l.remarks) })),
    });
  }

  cancel(id: unknown, reason: unknown) {
    return requestService.cancel(V.parseId(id, 'id'), V.requireText(reason, 'reason'));
  }

  complete(id: unknown, reason: unknown) {
    return requestService.complete(V.parseId(id, 'id'), V.requireText(reason, 'reason'));
  }

  allocate(id: unknown, rows: Array<{ requestDetailId: unknown; inventoryId: unknown; amount: unknown }>) {
    return allocationService.save(V.parseId(id, 'id'), rows.map(r => ({ requestDetailId: V.parseId(r.requestDetailId, 'requestDetailId'), inventoryId: V.parseId(r.inventoryId, 'inventoryId'), amount: V.parseNumber(r.amount, 'amount') })));
  }

  release(allocationId: unknown) {
    return allocationService.release(V.parseId(allocationId, 'allocationId'));
  }

  /** The three fixed scan steps of one pick: item label, bin, amount. */
  pick(allocationId: unknown, scan: ScanForm) {
    return pickingService.confirm(V.parseId(allocationId, 'allocationId'), parseScan(scan));
  }

  removePickLine(lineId: unknown) {
    return pickingService.removeLine(V.parseId(lineId, 'lineId'));
  }

  createHandover(form: { pickingId: unknown; handedBy: unknown; receivedBy: unknown; receiverName: unknown; vehiclePlateNumber: unknown; estimatedArrivalDate: unknown; serviceName: unknown; remarks: unknown; lines: Array<{ pickingDetailId: unknown; amount: unknown; remarks: unknown }> }) {
    return handoverService.create({
      pickingId: V.parseId(form.pickingId, 'pickingId'), handedBy: V.parseId(form.handedBy, 'handedBy'), receivedBy: V.parseOptionalId(form.receivedBy, 'receivedBy'),
      receiverName: V.parseText(form.receiverName), vehiclePlateNumber: V.parseText(form.vehiclePlateNumber), estimatedArrivalDate: V.parseOptionalDate(form.estimatedArrivalDate, 'estimatedArrivalDate'),
      serviceName: V.parseText(form.serviceName), remarks: V.parseText(form.remarks),
      lines: form.lines.map(l => ({ pickingDetailId: V.parseId(l.pickingDetailId, 'pickingDetailId'), amount: V.parseNumber(l.amount, 'amount'), remarks: V.parseText(l.remarks) })),
    });
  }

  updateHandoverLine(lineId: unknown, amount: unknown, remarks: unknown) {
    return handoverService.updateLine(V.parseId(lineId, 'lineId'), V.parseNumber(amount, 'amount'), V.parseText(remarks));
  }
}

export const requestController = new RequestController();

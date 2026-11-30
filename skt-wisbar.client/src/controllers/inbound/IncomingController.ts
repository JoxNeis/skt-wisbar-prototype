import { incomingService, type CountProgress, type IncomingFull, type IncomingLineView, type IncomingRow, type ScanPreview, type WeighingView } from '@/services/inbound/IncomingService';
import { ValidationManager as V } from '@/managers/ValidationManager';
import type { Acceptance } from '@/models/enums';

export type { CountProgress, IncomingFull, IncomingLineView, IncomingRow, ScanPreview, WeighingView };

export interface IncomingLineForm {
  id: number | null;
  batchId: unknown;
  amount: unknown;
  unitOfMeasurementId: unknown;
  acceptance: Acceptance;
  rejectReason: unknown;
  remarks: unknown;
  deliveryNoteDetailId: unknown;
}

export class IncomingController {
  list(): Promise<IncomingRow[]> {
    return incomingService.list();
  }

  get(id: unknown): Promise<IncomingFull> {
    return incomingService.get(V.parseId(id, 'id'));
  }

  start(deliveryNoteId: unknown): Promise<number> {
    return incomingService.start(V.parseId(deliveryNoteId, 'deliveryNoteId'));
  }

  updateArrival(id: unknown, form: { fromOrganizationId: unknown; toOrganizationId: unknown; vehiclePlateNumber: unknown; driverName: unknown; actualArrivalDate: unknown; serviceName: unknown; remarks: unknown }) {
    return incomingService.updateArrival(V.parseId(id, 'id'), {
      fromOrganizationId: V.parseId(form.fromOrganizationId, 'fromOrganizationId'), toOrganizationId: V.parseId(form.toOrganizationId, 'toOrganizationId'),
      vehiclePlateNumber: V.requireText(form.vehiclePlateNumber, 'vehiclePlateNumber').toUpperCase(), driverName: V.parseText(form.driverName),
      actualArrivalDate: V.parseDate(form.actualArrivalDate, 'actualArrivalDate'), serviceName: V.requireText(form.serviceName, 'serviceName'), remarks: V.parseText(form.remarks),
    });
  }

  /** Scan step 1: the item label. */
  previewScan(id: unknown, label: unknown): Promise<ScanPreview> {
    return incomingService.previewScan(V.parseId(id, 'id'), V.requireText(label, 'label'));
  }

  /** Scan step 2: the amount of this box. */
  addScan(id: unknown, label: unknown, amount: unknown, unitId: unknown) {
    return incomingService.addScan(V.parseId(id, 'id'), V.requireText(label, 'label'), V.parseNumber(amount, 'amount'), V.parseId(unitId, 'unitOfMeasurementId'));
  }

  saveLines(id: unknown, rows: IncomingLineForm[]) {
    return incomingService.saveLines(V.parseId(id, 'id'), rows.map(r => ({
      id: r.id && r.id > 0 ? r.id : null, batchId: V.parseId(r.batchId, 'batchId'), amount: V.parseNumber(r.amount, 'amount'), unitOfMeasurementId: V.parseId(r.unitOfMeasurementId, 'unitOfMeasurementId'),
      acceptance: r.acceptance, rejectReason: V.parseText(r.rejectReason), remarks: V.parseText(r.remarks), deliveryNoteDetailId: V.parseOptionalId(r.deliveryNoteDetailId, 'deliveryNoteDetailId'),
    })));
  }

  saveWeighing(id: unknown, weighingId: unknown, form: Record<string, unknown>) {
    return incomingService.saveWeighing(V.parseId(id, 'id'), V.parseOptionalId(weighingId, 'weighingId'), {
      incomingDetailId: V.parseId(form.incomingDetailId, 'incomingDetailId'), boxCount: V.parseNumber(form.boxCount, 'boxCount'),
      writtenNetWeight: V.parseNumber(form.writtenNetWeight, 'writtenNetWeight'), writtenGrossWeight: V.parseNumber(form.writtenGrossWeight, 'writtenGrossWeight'),
      actualPackagingWeight: V.parseNumber(form.actualPackagingWeight, 'actualPackagingWeight'), actualGrossWeight: V.parseNumber(form.actualGrossWeight, 'actualGrossWeight'),
      moistureContent: V.parseOptionalNumber(form.moistureContent, 'moistureContent'), remarks: V.parseText(form.remarks),
    });
  }

  removeWeighing(id: unknown, weighingId: unknown) {
    return incomingService.removeWeighing(V.parseId(id, 'id'), V.parseId(weighingId, 'weighingId'));
  }
}

export const incomingController = new IncomingController();

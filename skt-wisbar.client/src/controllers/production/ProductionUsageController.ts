import { productionUsageService, type DaySheetView, type PartKind, type PartView, type StagingBatch, type UsageLineView } from '@/services/production/ProductionUsageService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { DaySheetView, PartKind, PartView, StagingBatch, UsageLineView };

export class ProductionUsageController {
  forDay(productionId: unknown, date: unknown): Promise<DaySheetView> {
    return productionUsageService.forDay(V.parseId(productionId, 'productionId'), V.parseDate(date, 'date'));
  }

  open(productionId: unknown, date: unknown): Promise<number> {
    return productionUsageService.open(V.parseId(productionId, 'productionId'), V.parseDate(date, 'date'));
  }

  /** Usage scan step 1: the box label (a batch in staging). */
  resolveBox(sheetId: unknown, label: unknown) {
    return productionUsageService.resolveBox(V.parseId(sheetId, 'sheetId'), V.requireText(label, 'label'));
  }

  addUsage(sheetId: unknown, form: { groupId: unknown; batchId: unknown; boxCount: unknown; amount: unknown; unitOfMeasurementId: unknown; takenBy: unknown; givenBy: unknown; remarks: unknown }) {
    return productionUsageService.addUsage(V.parseId(sheetId, 'sheetId'), {
      groupId: V.parseId(form.groupId, 'productionGroupId'), batchId: V.parseId(form.batchId, 'batchId'), boxCount: V.parseOptionalNumber(form.boxCount, 'boxCount'),
      amount: V.parseNumber(form.amount, 'amount'), unitOfMeasurementId: V.parseId(form.unitOfMeasurementId, 'unitOfMeasurementId'),
      takenBy: V.parseId(form.takenBy, 'takenBy'), givenBy: V.parseId(form.givenBy, 'givenBy'), remarks: V.parseText(form.remarks),
    });
  }

  addPart(sheetId: unknown, kind: PartKind, form: { usageLineId: unknown; amount: unknown; unitOfMeasurementId: unknown; remarks: unknown; returnedBy?: unknown; receivedBy?: unknown }) {
    return productionUsageService.addPart(V.parseId(sheetId, 'sheetId'), kind, {
      usageLineId: V.parseId(form.usageLineId, 'productionGroupUsageDetailId'), amount: V.parseNumber(form.amount, 'amount'), unitOfMeasurementId: V.parseId(form.unitOfMeasurementId, 'unitOfMeasurementId'),
      remarks: V.parseText(form.remarks), returnedBy: V.parseOptionalId(form.returnedBy, 'returnedBy'), receivedBy: V.parseOptionalId(form.receivedBy, 'receivedBy'),
    });
  }

  removeLine(sheetId: unknown, kind: PartKind | 'usage', lineId: unknown) {
    return productionUsageService.removeLine(V.parseId(sheetId, 'sheetId'), kind, V.parseId(lineId, 'lineId'));
  }
}

export const productionUsageController = new ProductionUsageController();

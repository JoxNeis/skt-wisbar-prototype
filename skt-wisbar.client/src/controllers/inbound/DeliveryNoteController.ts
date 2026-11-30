import { deliveryNoteService, type DeliveryNoteFull, type DeliveryNoteLineView, type DeliveryNoteRow, type DeliveryNoteState } from '@/services/inbound/DeliveryNoteService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { DeliveryNoteFull, DeliveryNoteLineView, DeliveryNoteRow, DeliveryNoteState };

export interface DeliveryNoteForm {
  deliveryNumber: unknown;
  deliveryDate: unknown;
  fromOrganizationId: unknown;
  toOrganizationId: unknown;
  vehiclePlateNumber: unknown;
  estimatedArrivalDate: unknown;
  serviceName: unknown;
  remarks: unknown;
  lines: Array<{ itemId: unknown; batchId: unknown; amount: unknown; unitOfMeasurementId: unknown }>;
}

export class DeliveryNoteController {
  list(): Promise<DeliveryNoteRow[]> {
    return deliveryNoteService.list();
  }

  get(id: unknown): Promise<DeliveryNoteFull> {
    return deliveryNoteService.get(V.parseId(id, 'id'));
  }

  save(id: unknown, form: DeliveryNoteForm): Promise<number> {
    return deliveryNoteService.save(V.parseOptionalId(id, 'id'), {
      deliveryNumber: V.requireText(form.deliveryNumber, 'deliveryNumber'), deliveryDate: V.parseOptionalDate(form.deliveryDate, 'deliveryDate'),
      fromOrganizationId: V.parseId(form.fromOrganizationId, 'fromOrganizationId'), toOrganizationId: V.parseId(form.toOrganizationId, 'toOrganizationId'),
      vehiclePlateNumber: V.requireText(form.vehiclePlateNumber, 'vehiclePlateNumber'), estimatedArrivalDate: V.parseDate(form.estimatedArrivalDate, 'estimatedArrivalDate'),
      serviceName: V.requireText(form.serviceName, 'serviceName'), remarks: V.parseText(form.remarks),
      lines: form.lines.map(l => ({ itemId: V.parseId(l.itemId, 'itemId'), batchId: V.parseOptionalId(l.batchId, 'batchId'), amount: V.parseNumber(l.amount, 'amount'), unitOfMeasurementId: V.parseId(l.unitOfMeasurementId, 'unitOfMeasurementId') })),
    });
  }
}

export const deliveryNoteController = new DeliveryNoteController();

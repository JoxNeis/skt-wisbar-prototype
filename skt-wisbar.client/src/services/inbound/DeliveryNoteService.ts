// Delivery notes: what a sender says it is sending. Incoming direction: the reference the incoming is checked
// against. Outbound direction: issued by us at the handover to the driver.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { DeliveryNote } from '@/models/entities/inbound/DeliveryNote';
import { DeliveryNoteDetail } from '@/models/entities/inbound/DeliveryNoteDetail';
import { Incoming } from '@/models/entities/inbound/Incoming';
import { Handover } from '@/models/entities/request/Handover';
import type { DocumentStatus } from '@/models/enums';

export type DeliveryNoteState = 'draft' | 'expected' | 'late' | 'receiving' | 'received' | 'outgoing' | 'shipped';

export interface DeliveryNoteRow {
  id: number;
  documentNumber: string;
  deliveryNumber: string;
  direction: 'in' | 'out';
  fromName: string;
  toName: string;
  fromOrganizationId: number;
  toOrganizationId: number;
  deliveryDate: string | null;
  estimatedArrivalDate: string;
  vehiclePlateNumber: string;
  serviceName: string;
  status: DocumentStatus;
  state: DeliveryNoteState;
  lineCount: number;
  incomingId: number | null;
  incomingNumber: string | null;
  handoverId: number | null;
  createdByName: string;
  createdAt: string | null;
}

export interface DeliveryNoteLineView {
  id: number;
  itemId: number;
  itemCode: string;
  itemName: string;
  batchId: number | null;
  batchCode: string | null;
  productionDate: string | null;
  expiryDate: string | null;
  amount: number;
  unitOfMeasurementId: number;
  unitCode: string;
  baseAmount: number | null;
  baseUnitCode: string;
}

export interface DeliveryNoteFull {
  note: DeliveryNote;
  row: DeliveryNoteRow;
  lines: DeliveryNoteLineView[];
  meta: DocumentMeta;
}

export interface DeliveryNoteInput {
  deliveryNumber: string;
  deliveryDate: string | null;
  fromOrganizationId: number;
  toOrganizationId: number;
  vehiclePlateNumber: string;
  estimatedArrivalDate: string;
  serviceName: string;
  remarks: string | null;
  lines: Array<{ itemId: number; batchId: number | null; amount: number; unitOfMeasurementId: number }>;
}

export class DeliveryNoteService extends BaseService {
  private state(n: DeliveryNote, direction: 'in' | 'out', incoming: Incoming | undefined, handover: Handover | undefined): DeliveryNoteState {
    if (n.status === 'unsigned') return 'draft';
    if (direction === 'out') return handover?.isSigned ? 'shipped' : 'outgoing';
    if (incoming?.isSigned) return 'received';
    if (incoming) return 'receiving';
    return n.estimatedArrivalDate.slice(0, 10) < this.today() ? 'late' : 'expected';
  }

  private row(n: DeliveryNote, lines: DeliveryNoteDetail[], c: Catalog, incomings: Incoming[], handovers: Handover[]): DeliveryNoteRow {
    const locationId = this.locationId();
    const direction = n.fromOrganizationId === locationId ? 'out' : 'in';
    const incoming = incomings.find(i => i.deliveryNoteId === n.id && i.activeKey === 1 && !i.isDeleted);
    const handover = handovers.find(h => h.deliveryNoteId === n.id && h.activeKey === 1 && !h.isDeleted);
    return {
      id: n.id, documentNumber: n.documentNumber, deliveryNumber: n.deliveryNumber, direction,
      fromName: c.orgName(n.fromOrganizationId), toName: c.orgName(n.toOrganizationId), fromOrganizationId: n.fromOrganizationId, toOrganizationId: n.toOrganizationId,
      deliveryDate: n.deliveryDate, estimatedArrivalDate: n.estimatedArrivalDate, vehiclePlateNumber: n.vehiclePlateNumber, serviceName: n.serviceName,
      status: n.status, state: this.state(n, direction, incoming, handover), lineCount: lines.filter(l => l.deliveryNoteId === n.id).length,
      incomingId: incoming?.id ?? null, incomingNumber: incoming?.documentNumber ?? null, handoverId: handover?.id ?? null,
      createdByName: c.personName(n.createdBy), createdAt: n.createdAt,
    };
  }

  lineView(l: DeliveryNoteDetail, c: Catalog): DeliveryNoteLineView {
    const item = c.item(l.itemId);
    const batch = c.batch(l.batchId);
    const f = c.factor(l.itemId, l.unitOfMeasurementId);
    return {
      id: l.id, itemId: l.itemId, itemCode: item?.code ?? '', itemName: item?.name ?? '', batchId: l.batchId, batchCode: batch?.batchCode ?? null,
      productionDate: batch?.productionDate ?? null, expiryDate: batch?.expiryDate ?? null, amount: l.amount, unitOfMeasurementId: l.unitOfMeasurementId,
      unitCode: c.unitCode(l.unitOfMeasurementId), baseAmount: f === null ? null : Math.round(l.amount * f * 1000) / 1000, baseUnitCode: c.baseUnitCode(l.itemId),
    };
  }

  async list(): Promise<DeliveryNoteRow[]> {
    const [c, notes, lines, incomings, handovers] = await Promise.all([
      catalogService.load(), this.data.list(DeliveryNote, { location_id: this.locationId() }), this.data.list(DeliveryNoteDetail),
      this.data.list(Incoming), this.data.list(Handover),
    ]);
    return notes.map(n => this.row(n, lines, c, incomings, handovers)).sort((a, b) => b.id - a.id);
  }

  async get(id: number): Promise<DeliveryNoteFull> {
    const [c, note, lines, incomings, handovers] = await Promise.all([
      catalogService.load(), this.data.get(DeliveryNote, id), this.data.list(DeliveryNoteDetail, { delivery_note_id: id }),
      this.data.list(Incoming, { delivery_note_id: id }), this.data.list(Handover, { delivery_note_id: id }),
    ]);
    return { note, row: this.row(note, lines, c, incomings, handovers), lines: lines.map(l => this.lineView(l, c)), meta: await documentService.meta(note, c) };
  }

  private async checkLines(input: DeliveryNoteInput, c: Catalog) {
    ValidationManager.assert(input.lines.length > 0, 'Document.NoLines');
    for (const l of input.lines) {
      if (l.batchId && c.batch(l.batchId)?.itemId !== l.itemId) throw new AppError('DeliveryNote.Batch.WrongItem');
      if (c.factor(l.itemId, l.unitOfMeasurementId) === null) throw new AppError('Unit.NoConversion');
    }
  }

  /** Creates a draft, or replaces the header and lines of an existing draft. */
  async save(id: number | null, input: DeliveryNoteInput): Promise<number> {
    await this.requirePermission('delivery_note.manage');
    const c = await catalogService.load();
    const fields = {
      deliveryNumber: input.deliveryNumber, deliveryDate: input.deliveryDate, fromOrganizationId: input.fromOrganizationId, toOrganizationId: input.toOrganizationId,
      vehiclePlateNumber: input.vehiclePlateNumber.toUpperCase(), estimatedArrivalDate: input.estimatedArrivalDate, serviceName: input.serviceName, remarks: input.remarks,
    };
    await this.checkLines(input, c);
    return this.data.transaction(async () => {
      let note: DeliveryNote;
      if (id) {
        note = await this.data.get(DeliveryNote, id);
        documentService.assertDraft(note);
        note.assign(fields);
        ValidationManager.assertValid(note);
        note = await this.data.update(note, fields);
        for (const old of await this.data.list(DeliveryNoteDetail, { delivery_note_id: id })) await this.data.remove(DeliveryNoteDetail, old.id);
      } else {
        note = await documentService.createDraft(DeliveryNote.create(fields));
      }
      for (const l of input.lines) {
        await documentService.addLine(note, DeliveryNoteDetail.create({ deliveryNoteId: note.id, itemId: l.itemId, batchId: l.batchId, amount: l.amount, unitOfMeasurementId: l.unitOfMeasurementId }));
      }
      return note.id;
    });
  }

  async beforeSign(id: number) {
    const lines = await this.data.list(DeliveryNoteDetail, { delivery_note_id: id });
    ValidationManager.assert(lines.length > 0, 'Document.NoLines');
  }
}

export const deliveryNoteService = new DeliveryNoteService();

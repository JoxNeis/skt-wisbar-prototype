// Incoming: what actually arrived, checked line by line against the signed delivery note. Boxes are scanned in
// fixed steps (item label → amount); accepted lines go to storage, rejected lines to quarantine (via plotting).
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { deliveryNoteService, type DeliveryNoteLineView } from './DeliveryNoteService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { ScanRegistryManager } from '@/managers/ScanRegistryManager';
import { DeliveryNote } from '@/models/entities/inbound/DeliveryNote';
import { DeliveryNoteDetail } from '@/models/entities/inbound/DeliveryNoteDetail';
import { Incoming } from '@/models/entities/inbound/Incoming';
import { IncomingDetail } from '@/models/entities/inbound/IncomingDetail';
import { Weighing } from '@/models/entities/inbound/Weighing';
import { Batch } from '@/models/entities/item/Batch';
import { Plotting } from '@/models/entities/stock/Plotting';
import { PutAway } from '@/models/entities/stock/PutAway';
import type { Acceptance, DocumentStatus } from '@/models/enums';
import { addDays, round3, sum } from '@/utils/format';

export const BRAND_NOT_HANDLED = 'Brand tidak ditangani lokasi ini';
export const NOT_ON_NOTE = 'Tidak ada di surat jalan';

export interface IncomingRow {
  id: number;
  documentNumber: string;
  status: DocumentStatus;
  deliveryNoteId: number;
  deliveryNumber: string;
  fromName: string;
  actualArrivalDate: string;
  lineCount: number;
  accepted: number;
  rejected: number;
  unitCode: string;
  plotting: 'not_signed' | 'to_plot' | 'partly' | 'plotted';
  putAway: 'none' | 'unsigned' | 'signed';
  createdByName: string;
}

export interface IncomingLineView {
  id: number;
  deliveryNoteDetailId: number | null;
  batchId: number;
  batchCode: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  productionDate: string | null;
  expiryDate: string | null;
  amount: number;
  unitOfMeasurementId: number;
  unitCode: string;
  baseAmount: number;
  baseUnitCode: string;
  acceptance: Acceptance;
  rejectReason: string | null;
  remarks: string | null;
  brandOk: boolean;
  brandName: string;
  needWeighing: boolean;
  weighed: boolean;
  isNewBatch: boolean;
}

export interface WeighingView {
  id: number;
  incomingDetailId: number;
  batchCode: string;
  itemName: string;
  boxCount: number;
  writtenNetWeight: number;
  writtenGrossWeight: number;
  actualPackagingWeight: number;
  actualGrossWeight: number;
  measuredNetWeight: number;
  netWeightVariance: number;
  moistureContent: number | null;
  remarks: string | null;
  weighedByName: string;
}

export interface CountProgress {
  key: string;
  deliveryNoteDetailId: number | null;
  itemCode: string;
  itemName: string;
  batchCode: string | null;
  unitCode: string;
  onNote: number | null;
  accepted: number;
  rejected: number;
}

export interface IncomingFull {
  incoming: Incoming;
  meta: DocumentMeta;
  note: DeliveryNote;
  noteLines: DeliveryNoteLineView[];
  lines: IncomingLineView[];
  weighings: WeighingView[];
  progress: CountProgress[];
  needsWeighing: boolean;
  fromName: string;
  toName: string;
  canEdit: boolean;
  plotting: { open: number; planned: number; putAway: number; unitCode: string };
  /** Box labels a scanner would read, for trying the prototype without one. */
  demoLabels: Array<{ label: string; text: string }>;
}

export interface ScanPreview {
  label: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  batchCode: string;
  batchExists: boolean;
  onNote: boolean;
  deliveryNoteDetailId: number | null;
  unitOfMeasurementId: number;
  unitCode: string;
  baseUnitCode: string;
  amount: number | null;
  noteBase: number | null;
  countedBase: number;
  boxNumber: string | null;
  warnings: string[];
}

export interface IncomingLineInput {
  id: number | null;
  batchId: number;
  amount: number;
  unitOfMeasurementId: number;
  acceptance: Acceptance;
  rejectReason: string | null;
  remarks: string | null;
  deliveryNoteDetailId: number | null;
}

export interface WeighingInput {
  incomingDetailId: number;
  boxCount: number;
  writtenNetWeight: number;
  writtenGrossWeight: number;
  actualPackagingWeight: number;
  actualGrossWeight: number;
  moistureContent: number | null;
  remarks: string | null;
}

export class IncomingService extends BaseService {
  private lineView(l: IncomingDetail, c: Catalog, inc: Incoming, weighings: Weighing[]): IncomingLineView {
    const batch = c.batch(l.batchId);
    const item = c.item(batch?.itemId);
    const brand = c.brands.get(item?.brandId ?? 0);
    const type = item ? c.itemTypeOf(item.id) : undefined;
    return {
      id: l.id, deliveryNoteDetailId: l.deliveryNoteDetailId, batchId: l.batchId, batchCode: batch?.batchCode ?? '', itemId: item?.id ?? 0,
      itemCode: item?.code ?? '', itemName: item?.name ?? '', productionDate: batch?.productionDate ?? null, expiryDate: batch?.expiryDate ?? null,
      amount: l.amount, unitOfMeasurementId: l.unitOfMeasurementId, unitCode: c.unitCode(l.unitOfMeasurementId), baseAmount: l.baseAmount,
      baseUnitCode: c.baseUnitCode(item?.id), acceptance: l.acceptance, rejectReason: l.rejectReason, remarks: l.remarks,
      brandOk: !!item && c.isBrandHandled(inc.toOrganizationId, item.brandId, inc.actualArrivalDate), brandName: brand?.name ?? '',
      needWeighing: type?.needWeighing === 1, weighed: weighings.some(w => w.incomingDetailId === l.id),
      isNewBatch: !!batch?.createdAt && !!inc.createdAt && batch.createdAt >= inc.createdAt,
    };
  }

  async list(): Promise<IncomingRow[]> {
    const [c, incomings, lines, plottings, putAways] = await Promise.all([
      catalogService.load(), this.data.list(Incoming, { location_id: this.locationId() }), this.data.list(IncomingDetail),
      this.data.list(Plotting, { source_header_type: 'incoming' }), this.data.list(PutAway, { source_header_type: 'incoming' }),
    ]);
    const notes = await this.data.list(DeliveryNote);
    return incomings.map(inc => {
      const own = lines.filter(l => l.incomingId === inc.id);
      const plotted = sum(plottings.filter(p => p.sourceHeaderId === inc.id && p.status !== 'cancelled'), p => p.amount);
      const total = sum(own, l => l.baseAmount);
      const pa = putAways.filter(p => p.sourceHeaderId === inc.id && p.activeKey === 1)[0];
      const units = [...new Set(own.map(l => c.baseUnitCode(c.batch(l.batchId)?.itemId)))];
      return {
        id: inc.id, documentNumber: inc.documentNumber, status: inc.status, deliveryNoteId: inc.deliveryNoteId,
        deliveryNumber: notes.find(n => n.id === inc.deliveryNoteId)?.deliveryNumber ?? '', fromName: c.orgName(inc.fromOrganizationId),
        actualArrivalDate: inc.actualArrivalDate, lineCount: own.length,
        accepted: sum(own.filter(l => l.acceptance === 'accepted'), l => l.baseAmount), rejected: sum(own.filter(l => l.acceptance === 'rejected'), l => l.baseAmount),
        unitCode: units.length === 1 ? units[0] : '', createdByName: c.personName(inc.createdBy),
        plotting: !inc.isSigned ? 'not_signed' : plotted <= 0 ? 'to_plot' : plotted < total ? 'partly' : 'plotted',
        putAway: !pa ? 'none' : pa.isSigned ? 'signed' : 'unsigned',
      } satisfies IncomingRow;
    }).sort((a, b) => b.id - a.id);
  }

  async get(id: number): Promise<IncomingFull> {
    const inc = await this.data.get(Incoming, id);
    const [c, note, noteLines, lines, weighings, plottings] = await Promise.all([
      catalogService.load(), this.data.get(DeliveryNote, inc.deliveryNoteId), this.data.list(DeliveryNoteDetail, { delivery_note_id: inc.deliveryNoteId }),
      this.data.list(IncomingDetail, { incoming_id: id }), this.data.list(Weighing, { incoming_id: id }), this.data.list(Plotting, { source_header_id: id, source_header_type: 'incoming' }),
    ]);
    const views = lines.map(l => this.lineView(l, c, inc, weighings));
    const noteViews = noteLines.map(l => deliveryNoteService.lineView(l, c));
    const progress = this.progress(noteViews, views);
    const canEdit = inc.status === 'unsigned' && !inc.isDeleted && (await this.canManage());
    const total = sum(lines, l => l.baseAmount);
    const planned = sum(plottings.filter(p => p.status === 'planned'), p => p.amount);
    const done = sum(plottings.filter(p => p.status === 'put_away'), p => p.amount);
    const units = [...new Set(views.map(v => v.baseUnitCode))];
    return {
      incoming: inc, meta: await documentService.meta(inc, c), note, noteLines: noteViews, lines: views,
      weighings: weighings.map(w => {
        const line = views.find(v => v.id === w.incomingDetailId);
        return {
          id: w.id, incomingDetailId: w.incomingDetailId, batchCode: line?.batchCode ?? '', itemName: line?.itemName ?? '', boxCount: w.boxCount,
          writtenNetWeight: w.writtenNetWeight, writtenGrossWeight: w.writtenGrossWeight, actualPackagingWeight: w.actualPackagingWeight,
          actualGrossWeight: w.actualGrossWeight, measuredNetWeight: w.measuredNetWeight, netWeightVariance: w.netWeightVariance,
          moistureContent: w.moistureContent, remarks: w.remarks, weighedByName: c.personName(w.weighedBy),
        };
      }),
      progress, needsWeighing: views.some(v => v.needWeighing), fromName: c.orgName(inc.fromOrganizationId), toName: c.orgName(inc.toOrganizationId), canEdit,
      plotting: { open: round3(total - planned - done), planned, putAway: done, unitCode: units.length === 1 ? units[0] : '' },
      demoLabels: this.demoLabels(noteViews, c),
    };
  }

  private async canManage() {
    try { await this.requirePermission('incoming.manage'); return true; } catch { return false; }
  }

  /** Each delivery-note line against what has been counted for it, then the lines that are not on the note. */
  private progress(noteLines: DeliveryNoteLineView[], lines: IncomingLineView[]): CountProgress[] {
    const rows: CountProgress[] = noteLines.map(n => ({
      key: `dn-${n.id}`, deliveryNoteDetailId: n.id, itemCode: n.itemCode, itemName: n.itemName, batchCode: n.batchCode, unitCode: n.baseUnitCode,
      onNote: n.baseAmount, accepted: 0, rejected: 0,
    }));
    for (const l of lines) {
      let r = rows.find(x => x.deliveryNoteDetailId !== null && x.deliveryNoteDetailId === l.deliveryNoteDetailId);
      if (!r) {
        r = rows.find(x => x.deliveryNoteDetailId === null && x.batchCode === l.batchCode && x.itemCode === l.itemCode);
        if (!r) { r = { key: `x-${l.id}`, deliveryNoteDetailId: null, itemCode: l.itemCode, itemName: l.itemName, batchCode: l.batchCode, unitCode: l.baseUnitCode, onNote: null, accepted: 0, rejected: 0 }; rows.push(r); }
      }
      if (l.acceptance === 'accepted') r.accepted = round3(r.accepted + l.baseAmount); else r.rejected = round3(r.rejected + l.baseAmount);
      if (!r.batchCode) r.batchCode = l.batchCode;
    }
    return rows;
  }

  private demoLabels(noteLines: DeliveryNoteLineView[], c: Catalog) {
    const out: Array<{ label: string; text: string }> = [];
    noteLines.forEach((n, i) => {
      const batchCode = n.batchCode ?? `${n.itemCode.replace('ITM-', 'B')}-${String(new Date().getMonth() + 1).padStart(2, '0')}${i + 1}`;
      const prod = n.productionDate ?? addDays(this.today(), -7);
      const perBox = c.factor(n.itemId, n.unitOfMeasurementId) ?? 1;
      for (let box = 1; box <= Math.min(3, Math.ceil(n.amount)); box++) {
        out.push({ label: BarcodeManager.formatBoxLabel(n.itemCode, batchCode, prod, box, perBox, c.baseUnitCode(n.itemId)), text: `${n.itemCode} · ${batchCode} · box ${box}` });
      }
    });
    return out;
  }

  /** Starts receiving a signed delivery note. One active incoming per note (the database refuses a second). */
  async start(deliveryNoteId: number): Promise<number> {
    await this.requirePermission('incoming.manage');
    const note = await this.data.get(DeliveryNote, deliveryNoteId);
    if (!note.isSigned) throw new AppError('DeliveryNote.NotSigned');
    const existing = (await this.data.list(Incoming, { delivery_note_id: deliveryNoteId })).find(i => i.activeKey === 1);
    if (existing) throw new AppError('Incoming.DeliveryNote.AlreadyReceived', { incomingId: existing.id });
    const inc = await documentService.createDraft(Incoming.create({
      deliveryNoteId, fromOrganizationId: note.fromOrganizationId, toOrganizationId: note.toOrganizationId, vehiclePlateNumber: note.vehiclePlateNumber,
      actualArrivalDate: this.today(), serviceName: note.serviceName, driverName: null,
    }));
    return inc.id;
  }

  async updateArrival(id: number, fields: Pick<Incoming, 'fromOrganizationId' | 'toOrganizationId' | 'vehiclePlateNumber' | 'driverName' | 'actualArrivalDate' | 'serviceName' | 'remarks'>) {
    await this.requirePermission('incoming.manage');
    const inc = await this.data.get(Incoming, id);
    documentService.assertDraft(inc);
    inc.assign(fields);
    ValidationManager.assertValid(inc);
    await this.data.update(inc, fields);
  }

  /** Step 1 of a scan: read the box label and say what it is (the amount is asked next). */
  async previewScan(id: number, labelText: string): Promise<ScanPreview> {
    const inc = await this.data.get(Incoming, id);
    documentService.assertDraft(inc);
    const label = BarcodeManager.parseBoxLabel(labelText);
    if (!label) throw new AppError('Incoming.Scan.UnknownItem');
    const [c, noteLines, lines] = await Promise.all([catalogService.load(), this.data.list(DeliveryNoteDetail, { delivery_note_id: inc.deliveryNoteId }), this.data.list(IncomingDetail, { incoming_id: id })]);
    const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
    const byBatch = noteLines.find(n => same(c.batch(n.batchId)?.batchCode, label.batchCode) && (!label.itemCode || same(c.item(n.itemId)?.code, label.itemCode)));
    const byItem = label.itemCode ? noteLines.find(n => !n.batchId && same(c.item(n.itemId)?.code, label.itemCode)) : undefined;
    const noteLine = byBatch ?? byItem;
    const item = noteLine ? c.item(noteLine.itemId) : [...c.items.values()].find(i => same(i.code, label.itemCode));
    if (!item) throw new AppError(label.itemCode ? 'Incoming.Scan.UnknownItem' : 'Incoming.Scan.ItemNeeded');
    const batch = [...c.batches.values()].find(b => b.itemId === item.id && b.originOrganizationId === inc.fromOrganizationId && same(b.batchCode, label.batchCode));
    if (batch?.qualityStatus === 'rejected') throw new AppError('Incoming.Scan.BatchRejected');
    const labelUnit = label.unitCode ? [...c.units.values()].find(u => same(u.code, label.unitCode)) : undefined;
    const unitId = labelUnit && c.factor(item.id, labelUnit.id) !== null ? labelUnit.id : item.unitOfMeasurementId;
    const warnings: string[] = [];
    if (!noteLine) warnings.push(`${NOT_ON_NOTE}: baris akan di-reject.`);
    if (!c.isBrandHandled(inc.toOrganizationId, item.brandId, inc.actualArrivalDate)) warnings.push(`${BRAND_NOT_HANDLED}: baris akan di-reject.`);
    if (batch?.qualityStatus === 'on_hold') warnings.push('Batch ini sedang on hold.');
    if (ScanRegistryManager.isScanned(`incoming:${id}`, label.batchCode, label.boxNumber)) throw new AppError('Incoming.Scan.DuplicateBox');
    const counted = sum(lines.filter(l => batch && l.batchId === batch.id), l => l.baseAmount);
    return {
      label: label.raw, itemId: item.id, itemCode: item.code, itemName: item.name, batchCode: label.batchCode, batchExists: !!batch,
      onNote: !!noteLine, deliveryNoteDetailId: noteLine?.id ?? null, unitOfMeasurementId: unitId, unitCode: c.unitCode(unitId),
      baseUnitCode: c.unitCode(item.unitOfMeasurementId), amount: label.amount, noteBase: noteLine ? c.toBase(item.id, noteLine.unitOfMeasurementId, noteLine.amount) : null,
      countedBase: counted, boxNumber: label.boxNumber, warnings,
    };
  }

  /** Step 2 of a scan: add the amount of this box to its line (finding or creating the batch). */
  async addScan(id: number, labelText: string, amount: number, unitId: number): Promise<{ lineId: number; batchCode: string }> {
    await this.requirePermission('incoming.manage');
    const preview = await this.previewScan(id, labelText);
    ValidationManager.assert(amount > 0, 'IncomingDetail.Amount.MustBePositive');
    const inc = await this.data.get(Incoming, id);
    const c = await catalogService.load();
    const label = BarcodeManager.parseBoxLabel(labelText)!;
    const item = c.item(preview.itemId)!;
    const base = c.toBase(item.id, unitId, amount);
    const result = await this.data.transaction(async () => {
      let batch = [...c.batches.values()].find(b => b.itemId === item.id && b.originOrganizationId === inc.fromOrganizationId && b.batchCode.toLowerCase() === preview.batchCode.toLowerCase());
      if (!batch) {
        const shelf = item.shelfLife(c.itemTypeOf(item.id));
        const created = Batch.create({
          itemId: item.id, originOrganizationId: inc.fromOrganizationId, batchCode: preview.batchCode, productionDate: label.productionDate,
          expiryDate: label.productionDate && shelf !== null ? addDays(label.productionDate, shelf) : null, qualityStatus: 'released', administeredBy: this.actorId(),
        });
        ValidationManager.assertValid(created);
        batch = await this.data.insert(created);
      }
      const reject = !preview.onNote ? NOT_ON_NOTE : !c.isBrandHandled(inc.toOrganizationId, item.brandId, inc.actualArrivalDate) ? BRAND_NOT_HANDLED : null;
      const acceptance: Acceptance = reject ? 'rejected' : 'accepted';
      const existing = (await this.data.list(IncomingDetail, { incoming_id: id, batch_id: batch.id })).find(l => l.acceptance === acceptance && l.unitOfMeasurementId === unitId);
      if (existing) {
        const updated = await this.data.update(existing, { amount: round3(existing.amount + amount), baseAmount: round3(existing.baseAmount + base) });
        return { lineId: updated.id, batchCode: batch.batchCode };
      }
      const line = await documentService.addLine(inc, IncomingDetail.create({
        incomingId: id, deliveryNoteId: inc.deliveryNoteId, deliveryNoteDetailId: preview.deliveryNoteDetailId, batchId: batch.id, amount,
        unitOfMeasurementId: unitId, baseAmount: base, acceptance, rejectReason: reject, remarks: null,
      }));
      return { lineId: line.id, batchCode: batch.batchCode };
    });
    ScanRegistryManager.register(`incoming:${id}`, preview.batchCode, label.boxNumber);
    return result;
  }

  /** Saves the count grid: changed amounts, conditions, reasons and remarks; removed and split lines. */
  async saveLines(id: number, rows: IncomingLineInput[]) {
    await this.requirePermission('incoming.manage');
    const inc = await this.data.get(Incoming, id);
    documentService.assertDraft(inc);
    const c = await catalogService.load();
    const current = await this.data.list(IncomingDetail, { incoming_id: id });
    await this.data.transaction(async () => {
      for (const old of current) if (!rows.some(r => r.id === old.id)) {
        for (const w of await this.data.list(Weighing, { incoming_detail_id: old.id })) await this.data.remove(Weighing, w.id);
        await this.data.remove(IncomingDetail, old.id);
      }
      for (const r of rows) {
        const itemId = c.batch(r.batchId)?.itemId;
        if (!itemId) throw new AppError('IncomingDetail.BatchId.InvalidId');
        const fields = {
          batchId: r.batchId, amount: r.amount, unitOfMeasurementId: r.unitOfMeasurementId, baseAmount: c.toBase(itemId, r.unitOfMeasurementId, r.amount),
          acceptance: r.acceptance, rejectReason: r.acceptance === 'rejected' ? r.rejectReason : null, remarks: r.remarks, deliveryNoteDetailId: r.deliveryNoteDetailId,
        };
        const line = r.id ? current.find(x => x.id === r.id)! : IncomingDetail.create({ incomingId: id, deliveryNoteId: inc.deliveryNoteId });
        line.assign(fields);
        ValidationManager.assertValid(line);
        if (r.id) await this.data.update(line, fields);
        else await documentService.addLine(inc, line);
      }
    });
  }

  async saveWeighing(id: number, weighingId: number | null, input: WeighingInput) {
    await this.requirePermission('incoming.manage');
    const inc = await this.data.get(Incoming, id);
    documentService.assertDraft(inc);
    const c = await catalogService.load();
    const kg = [...c.units.values()].find(u => u.type === 'mass' && u.code === 'kg') ?? [...c.units.values()].find(u => u.type === 'mass');
    const w = weighingId ? await this.data.get(Weighing, weighingId) : Weighing.create({ incomingId: id, weighedBy: this.actorId(), weightUnitOfMeasurementId: kg?.id ?? 0 });
    w.assign({ ...input });
    ValidationManager.assertValid(w);
    if (weighingId) await this.data.update(w, { ...input });
    else await documentService.addLine(inc, w);
  }

  async removeWeighing(id: number, weighingId: number) {
    const inc = await this.data.get(Incoming, id);
    documentService.assertDraft(inc);
    await this.data.remove(Weighing, weighingId);
  }

  /** Checked when the supervisor signs. */
  async beforeSign(id: number) {
    const inc = await this.data.get(Incoming, id);
    ValidationManager.assertValid(inc);
    const c = await catalogService.load();
    const [lines, weighings] = await Promise.all([this.data.list(IncomingDetail, { incoming_id: id }), this.data.list(Weighing, { incoming_id: id })]);
    ValidationManager.assert(lines.length > 0, 'Document.NoLines');
    for (const l of lines) ValidationManager.assertValid(l);
    const missing = lines.filter(l => l.acceptance === 'accepted' && c.itemTypeOf(c.batch(l.batchId)?.itemId ?? 0)?.needWeighing === 1 && !weighings.some(w => w.incomingDetailId === l.id));
    if (missing.length) throw new AppError('Incoming.Weighing.Missing', { lines: missing.map(m => m.id) });
  }
}

export const incomingService = new IncomingService();

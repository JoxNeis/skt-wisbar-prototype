// Stock reversal: cancels a signed stock document by adding the exact opposite of every line. On signing, the
// opposite lines apply to bin stock, the original becomes reversed (read-only forever) and its "one active"
// keys are freed, so a correct new document can be made. A stock reversal can never be reversed.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { stockService } from '@/services/stock/StockService';
import { requestProgressService } from '@/services/request/RequestProgressService';
import { catalogService } from '@/services/reference/CatalogService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { StockMovement } from '@/models/entities/stock/StockMovement';
import { StockMovementDetail } from '@/models/entities/stock/StockMovementDetail';
import { StockReversal } from '@/models/entities/stock/StockReversal';
import { StockReversalDetail } from '@/models/entities/stock/StockReversalDetail';
import { PutAwayDetail } from '@/models/entities/stock/PutAwayDetail';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import { Picking } from '@/models/entities/stock/Picking';
import { PutAway } from '@/models/entities/stock/PutAway';
import { Plotting } from '@/models/entities/stock/Plotting';
import { Allocation } from '@/models/entities/stock/Allocation';
import { Handover } from '@/models/entities/request/Handover';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { HEADER_LABEL } from '@/models/documentTypes';
import type { DocumentStatus, MovementType, StockHeaderType } from '@/models/enums';

export interface ReversalCandidate {
  headerId: number;
  type: Exclude<StockHeaderType, 'stock_reversal'>;
  typeLabel: string;
  documentNumber: string;
  lineCount: number;
  createdAt: string | null;
  summary: string;
}

export interface ReversalLineView {
  id: number;
  originalLineId: number;
  binCode: string;
  warehouseCode: string;
  batchCode: string;
  itemName: string;
  type: MovementType;
  amount: number;
  unitCode: string;
  palletCount: number | null;
}

export interface StockReversalRow {
  id: number;
  documentNumber: string;
  status: DocumentStatus;
  originalNumber: string;
  originalType: string;
  lineCount: number;
  createdByName: string;
  createdAt: string | null;
}

export interface StockReversalFull extends StockReversalRow {
  reversal: StockReversal;
  meta: DocumentMeta;
  originalId: number;
  originalStatus: DocumentStatus;
  lines: ReversalLineView[];
}

export class StockReversalService extends BaseService {
  async candidates(): Promise<ReversalCandidate[]> {
    const [c, docs, reversals, lines, invs] = await Promise.all([
      catalogService.load(), this.data.list(StockMovement, { location_id: this.locationId(), status: 'signed' }), this.data.list(StockReversal),
      this.data.list(StockMovementDetail), this.data.list(WarehouseBinInventory),
    ]);
    const active = new Set(reversals.filter(r => r.activeKey === 1 && !r.isDeleted).map(r => r.reversedTransactionHeaderId));
    return docs.filter(d => d.transactionHeaderType !== 'stock_reversal' && !active.has(d.id)).map(d => {
      const own = lines.filter(l => l.transactionHeaderId === d.id);
      return {
        headerId: d.id, type: d.transactionHeaderType as ReversalCandidate['type'], typeLabel: HEADER_LABEL[d.transactionHeaderType], documentNumber: d.documentNumber,
        lineCount: own.length, createdAt: d.createdAt,
        summary: own.slice(0, 3).map(l => { const inv = invs.find(i => i.id === l.warehouseBinInventoryId); return `${l.type === 'in' ? '+' : '−'}${l.amount} ${c.bin(inv?.warehouseBinId)?.code ?? ''}`; }).join(', '),
      };
    }).sort((a, b) => b.headerId - a.headerId);
  }

  async list(): Promise<StockReversalRow[]> {
    const [c, reversals, headers, lines] = await Promise.all([catalogService.load(), this.data.list(StockReversal, { location_id: this.locationId() }), this.data.list(StockMovement), this.data.list(StockReversalDetail)]);
    return reversals.map(r => {
      const orig = headers.find(h => h.id === r.reversedTransactionHeaderId);
      return { id: r.id, documentNumber: r.documentNumber, status: r.status, originalNumber: orig?.documentNumber ?? '', originalType: HEADER_LABEL[r.reversedHeaderType], lineCount: lines.filter(l => l.stockReversalId === r.id).length, createdByName: c.personName(r.createdBy), createdAt: r.createdAt };
    }).sort((a, b) => b.id - a.id);
  }

  async get(id: number): Promise<StockReversalFull> {
    const [c, reversal, lines, invs] = await Promise.all([catalogService.load(), this.data.get(StockReversal, id), this.data.list(StockReversalDetail, { stock_reversal_id: id }), this.data.list(WarehouseBinInventory)]);
    const orig = await this.data.get(StockMovement, reversal.reversedTransactionHeaderId);
    return {
      id, reversal, documentNumber: reversal.documentNumber, status: reversal.status, originalNumber: orig.documentNumber, originalType: HEADER_LABEL[reversal.reversedHeaderType],
      originalId: orig.id, originalStatus: orig.status, lineCount: lines.length, createdByName: c.personName(reversal.createdBy), createdAt: reversal.createdAt, meta: await documentService.meta(reversal, c),
      lines: lines.map(l => {
        const inv = invs.find(i => i.id === l.warehouseBinInventoryId);
        const bin = c.bin(inv?.warehouseBinId);
        const batch = c.batch(inv?.batchId);
        return { id: l.id, originalLineId: l.reversesStockMovementDetailId, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '', batchCode: batch?.batchCode ?? '', itemName: c.item(batch?.itemId)?.name ?? '', type: l.type, amount: l.amount, unitCode: c.baseUnitCode(batch?.itemId), palletCount: l.palletCount };
      }),
    };
  }

  /** Creates the reversal with one opposite line for every line of the signed original. */
  async create(reversedHeaderId: number, remarks: string): Promise<number> {
    await this.requirePermission('stock_reversal.manage');
    const orig = await this.data.get(StockMovement, reversedHeaderId);
    if (orig.transactionHeaderType === 'stock_reversal') throw new AppError('StockReversal.CannotReverseReversal');
    if (!orig.isSigned) throw new AppError('StockReversal.NotStockDocument');
    const existing = (await this.data.list(StockReversal, { reversed_transaction_header_id: reversedHeaderId })).find(r => r.activeKey === 1 && !r.isDeleted);
    if (existing) throw new AppError('StockReversal.AlreadyActive', { id: existing.id });
    if (orig.transactionHeaderType === 'picking' && (await this.data.list(Handover, { picking_id: reversedHeaderId })).some(h => h.activeKey === 1 && !h.isDeleted)) throw new AppError('StockReversal.HasActiveHandover');
    ValidationManager.assert(!!remarks.trim(), 'StockReversal.Remarks.Required');
    const lines = await this.data.list(StockMovementDetail, { transaction_header_id: reversedHeaderId });
    return this.data.transaction(async () => {
      const r = await documentService.createDraft(StockReversal.create({ reversedTransactionHeaderId: reversedHeaderId, reversedHeaderType: orig.transactionHeaderType as StockReversal['reversedHeaderType'], remarks }));
      for (const l of lines) {
        await documentService.addLine(r, StockReversalDetail.create({
          stockReversalId: r.id, reversedTransactionHeaderId: reversedHeaderId, reversesStockMovementDetailId: l.id, warehouseBinInventoryId: l.warehouseBinInventoryId,
          type: l.type === 'in' ? 'out' : 'in', amount: l.amount, palletCount: l.palletCount, movedBy: this.actorId(),
        }));
      }
      return r.id;
    });
  }

  /** Every original line needs its exact opposite (checked when signing). */
  async beforeSign(id: number) {
    const r = await this.data.get(StockReversal, id);
    const [mine, originals] = await Promise.all([this.data.list(StockReversalDetail, { stock_reversal_id: id }), this.data.list(StockMovementDetail, { transaction_header_id: r.reversedTransactionHeaderId })]);
    const ok = originals.length === mine.length && originals.every(o => mine.some(m => m.reversesStockMovementDetailId === o.id && m.warehouseBinInventoryId === o.warehouseBinInventoryId && m.amount === o.amount && m.type !== o.type && (m.palletCount ?? null) === (o.palletCount ?? null)));
    if (!ok) throw new AppError('StockReversal.Incomplete');
  }

  async afterSign(id: number) {
    const r = await this.data.get(StockReversal, id);
    await stockService.apply(await this.data.list(StockReversalDetail, { stock_reversal_id: id }));
    const orig = await this.data.get(StockMovement, r.reversedTransactionHeaderId);
    await this.data.update(orig, { status: 'reversed' });
    await documentService.clearActiveKey(orig.transactionHeaderType, orig.id);
    if (orig.transactionHeaderType === 'put_away') {
      const pa = await this.data.get(PutAway, orig.id);
      for (const l of await this.data.list(PutAwayDetail, { put_away_id: orig.id })) {
        await this.data.update(l, { activeKey: null });
        await this.data.update(await this.data.get(Plotting, l.plottingId), { status: 'planned' });
      }
      if (pa.sourceHeaderType === 'handover') await requestProgressService.refresh((await this.data.get(Handover, pa.sourceHeaderId)).requestId);
    }
    if (orig.transactionHeaderType === 'picking') {
      const picking = await this.data.get(Picking, orig.id);
      for (const l of await this.data.list(PickingDetail, { picking_id: orig.id })) {
        await this.data.update(l, { activeKey: null });
        await this.data.update(await this.data.get(Allocation, l.allocationId), { status: 'released' });
      }
      await requestProgressService.refresh(picking.requestId);
    }
    await this.log('document.reverse', orig.transactionHeaderType, orig.id, `${orig.documentNumber} dibatalkan oleh stock reversal ${r.documentNumber}`);
  }
}

export const stockReversalService = new StockReversalService();

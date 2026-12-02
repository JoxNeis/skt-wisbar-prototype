// Put away: carries out the plottings of one source document and raises bin stock when signed. Each move is
// scanned in fixed steps: item label → bin → amount. One active put away per incoming or handover; a production
// day sheet may have several (returns during the day).
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { plottingService, type PlotSource, type PlotSourceLine } from './PlottingService';
import { stockService } from '@/services/stock/StockService';
import { requestProgressService } from '@/services/request/RequestProgressService';
import { catalogService } from '@/services/reference/CatalogService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { Plotting } from '@/models/entities/stock/Plotting';
import { PutAway } from '@/models/entities/stock/PutAway';
import { PutAwayDetail } from '@/models/entities/stock/PutAwayDetail';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { Handover } from '@/models/entities/request/Handover';
import type { BinType, PlottingSourceHeaderType } from '@/models/enums';
import { round3 } from '@/utils/format';

export interface ScanTaskView {
  /** plotting (put away) or allocation (picking) */
  id: number;
  binId: number;
  binCode: string;
  warehouseCode: string;
  binType: BinType;
  itemId: number;
  itemCode: string;
  itemName: string;
  batchId: number;
  batchCode: string;
  expiryDate: string | null;
  amount: number;
  unitCode: string;
  /** a label a scanner would read, for trying the prototype */
  demoLabel: string;
}

export interface PutAwayLineView {
  id: number;
  binCode: string;
  warehouseCode: string;
  itemName: string;
  batchCode: string;
  amount: number;
  unitCode: string;
  palletCount: number | null;
  movedByName: string;
  occurredAt: string;
}

export interface PutAwayView {
  source: PlotSource;
  sourceLines: PlotSourceLine[];
  current: { putAway: PutAway; meta: DocumentMeta; lines: PutAwayLineView[] } | null;
  history: Array<{ id: number; documentNumber: string; status: string; lineCount: number; signedByName: string | null }>;
  tasks: ScanTaskView[];
  canScan: boolean;
  blockers: string[];
}

export interface PutAwayRow extends PlotSource {
  putAwayId: number | null;
  putAwayNumber: string | null;
  putAwayStatus: 'none' | 'unsigned' | 'signed';
  tasksOpen: number;
  linesDone: number;
  openToPlot: number;
}

export interface ScanInput {
  label: string;
  binCode: string;
  amount: number;
  palletCount: number | null;
}

export class PutAwayService extends BaseService {
  private multiple(type: PlottingSourceHeaderType) {
    return type === 'production_group_usage';
  }

  async forSource(headerType: PlottingSourceHeaderType, headerId: number): Promise<PutAwayView> {
    const [c, plottings, putAways, lines, invs] = await Promise.all([
      catalogService.load(), this.data.list(Plotting, { source_header_id: headerId, source_header_type: headerType }),
      this.data.list(PutAway, { source_header_id: headerId, source_header_type: headerType }), this.data.list(PutAwayDetail, { source_header_id: headerId }),
      this.data.list(WarehouseBinInventory),
    ]);
    const { source, lines: sourceLines } = await plottingService.sourceLines(headerType, headerId, c, plottings);
    const active = putAways.filter(p => !p.isDeleted && p.activeKey === 1);
    const open = active.find(p => p.status === 'unsigned') ?? null;
    const current = open ?? (this.multiple(headerType) ? null : active.find(p => p.isSigned) ?? null);
    const inv = new Map(invs.map(i => [i.id, i]));
    const activeLines = lines.filter(l => l.activeKey === 1);
    const tasks: ScanTaskView[] = plottings.filter(p => p.status === 'planned' && !activeLines.some(l => l.plottingId === p.id)).map(p => {
      const bin = c.bin(inv.get(p.warehouseBinInventoryId)?.warehouseBinId);
      const batch = c.batch(p.batchId);
      const item = c.item(batch?.itemId);
      return {
        id: p.id, binId: bin?.id ?? 0, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '', binType: bin?.type ?? 'storage',
        itemId: item?.id ?? 0, itemCode: item?.code ?? '', itemName: item?.name ?? '', batchId: p.batchId, batchCode: batch?.batchCode ?? '', expiryDate: batch?.expiryDate ?? null,
        amount: p.amount, unitCode: c.baseUnitCode(item?.id),
        demoLabel: BarcodeManager.formatBoxLabel(item?.code ?? '', batch?.batchCode ?? '', batch?.productionDate ?? null, 1, p.amount, c.baseUnitCode(item?.id)),
      };
    });
    const lineView = (l: PutAwayDetail): PutAwayLineView => {
      const i = inv.get(l.warehouseBinInventoryId);
      const bin = c.bin(i?.warehouseBinId);
      const batch = c.batch(i?.batchId);
      return {
        id: l.id, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '', itemName: c.item(batch?.itemId)?.name ?? '',
        batchCode: batch?.batchCode ?? '', amount: l.amount, unitCode: c.baseUnitCode(batch?.itemId), palletCount: l.palletCount, movedByName: c.personName(l.movedBy), occurredAt: l.occurredAt,
      };
    };
    let canScan = false;
    try { await this.requirePermission('floor.scan'); canScan = true; } catch { /* read only */ }
    if (!canScan) try { await this.requirePermission('put_away.manage'); canScan = true; } catch { /* read only */ }
    return {
      source, sourceLines, tasks, canScan: canScan && (!current || current.status === 'unsigned'),
      current: current ? { putAway: current, meta: await documentService.meta(current, c), lines: lines.filter(l => l.putAwayId === current.id && !l.isDeleted).map(lineView) } : null,
      history: putAways.filter(p => p !== current).map(p => {
        const so = p.isSigned ? 'signed' : p.status;
        return { id: p.id, documentNumber: p.documentNumber, status: p.isDeleted ? 'deleted' : so, lineCount: lines.filter(l => l.putAwayId === p.id).length, signedByName: null };
      }),
      blockers: current?.status === 'unsigned' ? await this.blockers(current) : [],
    };
  }

  /** What still stops the put away from being signed. */
  async blockers(pa: PutAway): Promise<string[]> {
    const out: string[] = [];
    const [lines, plottings] = await Promise.all([this.data.list(PutAwayDetail, { put_away_id: pa.id }), this.data.list(Plotting, { source_header_id: pa.sourceHeaderId, source_header_type: pa.sourceHeaderType })]);
    if (!lines.length) out.push('Belum ada baris put away.');
    if (!this.multiple(pa.sourceHeaderType)) {
      const all = await this.data.list(PutAwayDetail, { source_header_id: pa.sourceHeaderId });
      const openPlans = plottings.filter(p => p.status === 'planned' && !all.some(l => l.plottingId === p.id && l.activeKey === 1));
      if (openPlans.length) out.push(`${openPlans.length} plotting belum di-put away.`);
      const c = await catalogService.load();
      const { lines: src } = await plottingService.sourceLines(pa.sourceHeaderType, pa.sourceHeaderId, c, plottings);
      const unplotted = src.filter(s => s.open > 0);
      if (unplotted.length) out.push(`${unplotted.length} baris sumber belum di-plot penuh.`);
    }
    return out;
  }

  /** Every source with plottings, and where its put away stands. */
  async list(): Promise<PutAwayRow[]> {
    const [rows, putAways, lines, plottings] = await Promise.all([
      plottingService.sources(), this.data.list(PutAway, { location_id: this.locationId() }), this.data.list(PutAwayDetail), this.data.list(Plotting, { status: 'planned' }),
    ]);
    return rows.filter(r => r.plannedCount + r.putAwayCount > 0 || putAways.some(p => p.sourceHeaderId === r.headerId)).map(r => {
      const pas = putAways.filter(p => p.sourceHeaderId === r.headerId && p.activeKey === 1);
      const pa = pas.find(p => p.status === 'unsigned') ?? pas[0] ?? null;
      const active = lines.filter(l => l.activeKey === 1);
      const open = plottings.filter(p => p.sourceHeaderId === r.headerId && p.sourceHeaderType === r.headerType && !active.some(l => l.plottingId === p.id));
      return {
        ...r, putAwayId: pa?.id ?? null, putAwayNumber: pa?.documentNumber ?? null, putAwayStatus: !pa ? 'none' : pa.isSigned ? 'signed' : 'unsigned',
        tasksOpen: open.length, linesDone: pa ? active.filter(l => l.putAwayId === pa.id).length : 0, openToPlot: r.openLines,
      } satisfies PutAwayRow;
    });
  }

  /**
   * One scanned move: the label must be the plotted batch, the bin must be the plotted bin, the amount at most the
   * plotted amount. Less than planned: the plotting is cancelled with a reason and a new plotting of the moved
   * amount is carried out instead; the rest goes back to be plotted again.
   */
  async confirm(plottingId: number, scan: ScanInput): Promise<void> {
    if (!(await this.hasAny('floor.scan', 'put_away.manage'))) throw new AppError('Permission.Denied');
    const [c, plotting] = await Promise.all([catalogService.load(), this.data.get(Plotting, plottingId)]);
    if (plotting.status !== 'planned') throw new AppError('Plotting.NotPlanned');
    const inv = await this.data.get(WarehouseBinInventory, plotting.warehouseBinInventoryId);
    const bin = c.bin(inv.warehouseBinId)!;
    const batch = c.batch(plotting.batchId)!;
    const item = c.item(batch.itemId)!;
    const label = BarcodeManager.parseBoxLabel(scan.label);
    if (!label || !BarcodeManager.labelMatches(label, item.code, batch.batchCode)) throw new AppError('PutAway.Scan.WrongItem');
    if (!BarcodeManager.sameBin(scan.binCode, bin.code)) throw new AppError('PutAway.Scan.WrongBin');
    if (!bin.active) throw new AppError('Plotting.Bin.Inactive');
    ValidationManager.assert(scan.amount > 0, 'PutAwayDetail.Amount.MustBePositive');
    if (scan.amount > plotting.amount + 1e-9) throw new AppError('PutAway.Amount.MoreThanPlanned');

    await this.data.transaction(async () => {
      const pa = await this.openPutAway(plotting.sourceHeaderType, plotting.sourceHeaderId);
      let carried = plotting;
      if (scan.amount < plotting.amount - 1e-9) {
        await this.data.update(plotting, { status: 'cancelled', cancelReason: `Hanya muat ${round3(scan.amount)} dari ${plotting.amount} saat put away` });
        carried = await this.data.insert(Plotting.create({
          warehouseBinInventoryId: plotting.warehouseBinInventoryId, batchId: plotting.batchId, amount: round3(scan.amount), reservedBy: this.actorId(), reservedAt: this.now(),
          sourceTransactionId: plotting.sourceTransactionId, sourceTransactionType: plotting.sourceTransactionType, sourceHeaderId: plotting.sourceHeaderId,
          sourceHeaderType: plotting.sourceHeaderType, status: 'planned', remarks: 'Sisa plotting setelah put away sebagian',
        }));
      }
      await documentService.addLine(pa, PutAwayDetail.create({
        putAwayId: pa.id, sourceHeaderId: pa.sourceHeaderId, plottingId: carried.id, warehouseBinInventoryId: carried.warehouseBinInventoryId,
        type: 'in', amount: carried.amount, palletCount: scan.palletCount, movedBy: this.actorId(),
      }));
    });
  }

  private async hasAny(...codes: Array<'floor.scan' | 'put_away.manage'>) {
    for (const code of codes) { try { await this.requirePermission(code); return true; } catch { /* next */ } }
    return false;
  }

  /** The unsigned put away of a source, created with the first confirmed move. */
  private async openPutAway(type: PlottingSourceHeaderType, headerId: number): Promise<PutAway> {
    const existing = (await this.data.list(PutAway, { source_header_id: headerId, source_header_type: type })).filter(p => p.activeKey === 1 && !p.isDeleted);
    const open = existing.find(p => p.status === 'unsigned');
    if (open) return open;
    if (!this.multiple(type) && existing.length) throw new AppError('PutAway.AlreadyActive');
    return documentService.createDraft(PutAway.create({ sourceHeaderId: headerId, sourceHeaderType: type }));
  }

  /** Removes a confirmed line from the draft; its plotting is planned again. */
  async removeLine(lineId: number) {
    const line = await this.data.get(PutAwayDetail, lineId);
    const pa = await this.data.get(PutAway, line.putAwayId);
    documentService.assertDraft(pa);
    await this.data.update(line, { activeKey: null });
    await this.data.remove(PutAwayDetail, lineId);
  }

  async beforeSign(id: number) {
    const pa = await this.data.get(PutAway, id);
    const blockers = await this.blockers(pa);
    if (blockers.length) throw new AppError(blockers[0].includes('plotting belum') ? 'PutAway.OpenPlottings' : blockers[0].includes('sumber') ? 'PutAway.SourceNotFullyPlotted' : 'Document.NoLines', { blockers });
  }

  /** On signing: bin stock rises by each line and each plotting becomes put_away. */
  async afterSign(id: number) {
    const pa = await this.data.get(PutAway, id);
    const lines = await this.data.list(PutAwayDetail, { put_away_id: id });
    await stockService.apply(lines);
    for (const l of lines) {
      const p = await this.data.get(Plotting, l.plottingId);
      await this.data.update(p, { status: 'put_away' });
    }
    if (pa.sourceHeaderType === 'handover') {
      const ho = await this.data.get(Handover, pa.sourceHeaderId);
      await requestProgressService.refresh(ho.requestId);
    }
  }
}

export const putAwayService = new PutAwayService();

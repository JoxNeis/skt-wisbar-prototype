// Plotting: which bin a received quantity will go into, before it is moved. Sources: an incoming line, a
// handover line (into a warehouse) or a production group return. Bins are suggested in sort_sequence order and
// filled up to their room left; a planned plotting takes its room at once. Plotting never changes stock.
import { BaseService } from '@/services/base/BaseService';
import { permissionService } from '@/services/authentication/PermissionService';
import { stockService, type StockPicture } from '@/services/stock/StockService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { Incoming } from '@/models/entities/inbound/Incoming';
import { IncomingDetail } from '@/models/entities/inbound/IncomingDetail';
import { Handover } from '@/models/entities/request/Handover';
import { HandoverDetail } from '@/models/entities/request/HandoverDetail';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { ProductionGroupUsage } from '@/models/entities/production/ProductionGroupUsage';
import { ProductionGroupUsageDetail } from '@/models/entities/production/ProductionGroupUsageDetail';
import { ProductionGroupReturn } from '@/models/entities/production/ProductionGroupReturn';
import { Plotting } from '@/models/entities/stock/Plotting';
import { PutAwayDetail } from '@/models/entities/stock/PutAwayDetail';
import { PutAway } from '@/models/entities/stock/PutAway';
import type { WarehouseBin } from '@/models/entities/facility/WarehouseBin';
import type { BinType, DocumentStatus, PlottingSourceHeaderType, PlottingSourceLineType, PlottingStatus } from '@/models/enums';
import { HEADER_LABEL } from '@/models/documentTypes';
import { naturalCompare, round3, sum } from '@/utils/format';

export type PlotTarget = 'storage' | 'quarantine' | 'warehouse' | 'staging' | 'return';

export interface PlotSourceLine {
  sourceLineId: number;
  sourceLineType: PlottingSourceLineType;
  itemId: number;
  itemCode: string;
  itemName: string;
  batchId: number;
  batchCode: string;
  expiryDate: string | null;
  unitCode: string;
  total: number;
  plotted: number;
  putAway: number;
  open: number;
  target: PlotTarget;
  targetLabel: string;
}

export interface SuggestedBin {
  binId: number;
  binCode: string;
  warehouseCode: string;
  amount: number;
  maximum: number | null;
  roomBefore: number | null;
}

export interface PlotSuggestion {
  sourceLineId: number;
  bins: SuggestedBin[];
  unplotted: number;
  rules: string[];
  warnings: string[];
}

export interface BinOption {
  binId: number;
  binCode: string;
  warehouseCode: string;
  binType: BinType;
  room: number | null;
  /** designation maximum for the item; null = not designated */
  maximum: number | null;
  stock: number;
}

export interface PlottingRow {
  id: number;
  sourceLineId: number;
  binId: number;
  binCode: string;
  warehouseCode: string;
  itemCode: string;
  itemName: string;
  batchCode: string;
  amount: number;
  unitCode: string;
  status: PlottingStatus;
  cancelReason: string | null;
  reservedByName: string;
  reservedAt: string;
  putAwayNumber: string | null;
}

export interface PlotSource {
  headerType: PlottingSourceHeaderType;
  headerId: number;
  documentNumber: string;
  typeLabel: string;
  status: DocumentStatus;
  label: string;
  date: string | null;
}

export interface PlottingView {
  source: PlotSource;
  lines: PlotSourceLine[];
  suggestions: PlotSuggestion[];
  options: Record<number, BinOption[]>;
  plottings: PlottingRow[];
  canPlot: boolean;
}

export interface PlottingSourceRow extends PlotSource {
  lineCount: number;
  openLines: number;
  plannedCount: number;
  putAwayCount: number;
}

const round = round3;

export class PlottingService extends BaseService {
  // ---------------------------------------------------------------- source lines

  /** The lines of a source document that can be plotted, with what is already plotted. */
  async sourceLines(headerType: PlottingSourceHeaderType, headerId: number, c: Catalog, plottings?: Plotting[]): Promise<{ source: PlotSource; lines: PlotSourceLine[] }> {
    const plots = plottings ?? await this.data.list(Plotting, { source_header_id: headerId, source_header_type: headerType });
    const done = (lineId: number, type: PlottingSourceLineType) => plots.filter(p => p.sourceTransactionId === lineId && p.sourceTransactionType === type);
    const make = (sourceLineId: number, sourceLineType: PlottingSourceLineType, batchId: number, total: number, target: PlotTarget, targetLabel: string): PlotSourceLine => {
      const batch = c.batch(batchId);
      const item = c.item(batch?.itemId);
      const mine = done(sourceLineId, sourceLineType);
      const plotted = sum(mine.filter(p => p.status !== 'cancelled'), p => p.amount);
      return {
        sourceLineId, sourceLineType, itemId: item?.id ?? 0, itemCode: item?.code ?? '', itemName: item?.name ?? '', batchId, batchCode: batch?.batchCode ?? '',
        expiryDate: batch?.expiryDate ?? null, unitCode: c.baseUnitCode(item?.id), total, plotted, putAway: sum(mine.filter(p => p.status === 'put_away'), p => p.amount),
        open: round(total - plotted), target, targetLabel,
      };
    };

    if (headerType === 'incoming') {
      const inc = await this.data.get(Incoming, headerId);
      const lines = await this.data.list(IncomingDetail, { incoming_id: headerId });
      return {
        source: { headerType, headerId, documentNumber: inc.documentNumber, typeLabel: HEADER_LABEL.incoming, status: inc.status, label: `dari ${c.orgName(inc.fromOrganizationId)}`, date: inc.actualArrivalDate },
        lines: lines.map(l => make(l.id, 'incoming_detail', l.batchId, l.baseAmount, l.acceptance === 'accepted' ? 'storage' : 'quarantine', l.acceptance === 'accepted' ? 'Gudang utama: bin storage / buffer' : 'Gudang karantina')),
      };
    }
    if (headerType === 'handover') {
      const ho = await this.data.get(Handover, headerId);
      const [lines, pickLines] = await Promise.all([this.data.list(HandoverDetail, { handover_id: headerId }), this.data.list(PickingDetail, { picking_id: ho.pickingId })]);
      const invs = await this.data.list(WarehouseBinInventory, { id: pickLines.map(p => p.warehouseBinInventoryId) });
      const to = c.warehouse(ho.toWarehouseId);
      return {
        source: { headerType, headerId, documentNumber: ho.documentNumber, typeLabel: HEADER_LABEL.handover, status: ho.status, label: `ke ${c.warehouseLabel(ho.toWarehouseId)}`, date: ho.handedOverAt },
        lines: lines.filter(l => l.activeKey === 1).map(l => {
          const pick = pickLines.find(p => p.id === l.pickingDetailId);
          const batchId = invs.find(i => i.id === pick?.warehouseBinInventoryId)?.batchId ?? 0;
          return make(l.id, 'handover_detail', batchId, l.baseAmount, 'warehouse', to ? `${to.code} · ${to.name}` : '—');
        }),
      };
    }
    const sheet = await this.data.get(ProductionGroupUsage, headerId);
    const [returns, usages] = await Promise.all([this.data.list(ProductionGroupReturn, { production_group_usage_id: headerId }), this.data.list(ProductionGroupUsageDetail, { production_group_usage_id: headerId })]);
    const staging = c.productionWarehouse(sheet.productionId, 'staging');
    return {
      source: { headerType, headerId, documentNumber: sheet.documentNumber, typeLabel: HEADER_LABEL.production_group_usage, status: sheet.status, label: `retur grup · ${c.productions.get(sheet.productionId)?.name ?? ''}`, date: sheet.usageDate },
      lines: returns.map(r => {
        const usage = usages.find(u => u.id === r.productionGroupUsageDetailId);
        const itemId = c.batch(usage?.batchId)?.itemId ?? 0;
        return make(r.id, 'production_group_return', usage?.batchId ?? 0, c.toBase(itemId, r.unitOfMeasurementId, r.amount), 'staging', staging ? `${staging.code} · ${staging.name}` : 'Staging produksi');
      }),
    };
  }

  // ---------------------------------------------------------------- target bins

  /** Active bins a source line may be plotted into, with the room left for its item (null = no limit). */
  candidateBins(line: PlotSourceLine, toWarehouseId: number | null, c: Catalog, picture: StockPicture, productionId: number | null): BinOption[] {
    const date = this.today();
    const locationId = this.locationId();
    let bins: WarehouseBin[] = [];
    if (line.target === 'storage') {
      const mains = c.warehousesAt(locationId).filter(w => w.warehouseType === 'main').map(w => w.id);
      bins = [...c.bins.values()].filter(b => mains.includes(b.warehouseId) && (b.type === 'storage' || b.type === 'buffer'));
    } else if (line.target === 'quarantine') {
      const qs = c.warehousesAt(locationId).filter(w => w.warehouseType === 'quarantine').map(w => w.id);
      bins = [...c.bins.values()].filter(b => qs.includes(b.warehouseId) && b.type === 'quarantine');
    } else if (line.target === 'staging' && productionId) {
      const st = c.productionWarehouse(productionId, 'staging');
      bins = st ? c.binsOf(st.id) : [];
    } else if (toWarehouseId) {
      const to = c.warehouse(toWarehouseId);
      bins = c.binsOf(toWarehouseId);
      if (to?.warehouseType === 'main') bins = bins.filter(b => b.type === 'storage' || b.type === 'buffer');
      // a production's return warehouse receives into its assigned return bins only
      const returnBins = c.returnBins.filter(r => r.warehouseId === toWarehouseId && r.isValidOn(date)).map(r => r.warehouseBinId);
      if (returnBins.length) bins = bins.filter(b => returnBins.includes(b.id));
    }
    bins = bins.filter(b => b.active);
    // bins are designated per item: when some bins are designated for the item, only those are offered
    const designated = bins.filter(b => c.designation(b.id, line.itemId, date));
    const otherItemOnly = (b: WarehouseBin) => c.designationsOfBin(b.id, date).length > 0 && !c.designation(b.id, line.itemId, date);
    const pool = designated.length ? designated : bins.filter(b => !otherItemOnly(b));
    return pool.sort((a, b) => a.sortSequence - b.sortSequence || naturalCompare(a.code, b.code)).map(b => ({
      binId: b.id, binCode: b.code, warehouseCode: c.warehouse(b.warehouseId)?.code ?? '', binType: b.type,
      room: stockService.roomLeft(c, picture, b.id, line.itemId, date), maximum: c.designation(b.id, line.itemId, date)?.maximumAmount ?? null, stock: stockService.binTotal(picture, b.id),
    }));
  }

  /** Fill the candidate bins in order up to their room left; split the line when one bin is not enough. */
  suggest(line: PlotSourceLine, options: BinOption[], excludeBinIds: number[] = []): PlotSuggestion {
    const rules = ['Bin aktif', 'Urut sort_sequence'];
    if (line.target === 'storage') rules.push('Bin storage / buffer', 'Designasi item');
    if (line.target === 'quarantine') rules.push('Bin karantina');
    const warnings: string[] = [];
    let left = line.open;
    const bins: SuggestedBin[] = [];
    // a batch already in a bin is kept together when that bin still has room
    const ordered = [...options];
    for (const o of ordered) {
      if (left <= 0) break;
      if (excludeBinIds.includes(o.binId)) continue;
      const room = o.room === null ? Infinity : o.room;
      if (room <= 0) continue;
      const take = round(Math.min(left, room));
      bins.push({ binId: o.binId, binCode: o.binCode, warehouseCode: o.warehouseCode, amount: take, maximum: o.maximum, roomBefore: o.room });
      left = round(left - take);
    }
    if (excludeBinIds.length) warnings.push(`Tanpa bin: ${options.filter(o => excludeBinIds.includes(o.binId)).map(o => o.binCode).join(', ')}`);
    if (!options.length) warnings.push('Tidak ada bin aktif yang cocok untuk item ini. Tambahkan designasi bin.');
    else if (left > 0) warnings.push(`Ruang tidak cukup: ${left} ${line.unitCode} belum bisa di-plot.`);
    return { sourceLineId: line.sourceLineId, bins, unplotted: left, rules, warnings };
  }

  async forSource(headerType: PlottingSourceHeaderType, headerId: number, excludeBinIds: number[] = []): Promise<PlottingView> {
    const [c, picture, plottings, putLines, putAways] = await Promise.all([
      catalogService.load(), stockService.picture(), this.data.list(Plotting, { source_header_id: headerId, source_header_type: headerType }),
      this.data.list(PutAwayDetail, { source_header_id: headerId }), this.data.list(PutAway, { source_header_id: headerId }),
    ]);
    const { source, lines } = await this.sourceLines(headerType, headerId, c, plottings);
    const ho = headerType === 'handover' ? await this.data.get(Handover, headerId) : null;
    const sheet = headerType === 'production_group_usage' ? await this.data.get(ProductionGroupUsage, headerId) : null;
    const options: Record<number, BinOption[]> = {};
    const suggestions: PlotSuggestion[] = [];
    for (const l of lines) {
      options[l.sourceLineId] = this.candidateBins(l, ho?.toWarehouseId ?? null, c, picture, sheet?.productionId ?? null);
      if (l.open > 0) suggestions.push(this.suggest(l, options[l.sourceLineId], excludeBinIds));
    }
    const invs = new Map(picture.inventories.map(i => [i.id, i]));
    const allowed = await permissionService.has('plotting.manage');
    const canPlot = allowed && (headerType === 'production_group_usage' ? source.status !== 'reversed' : source.status === 'signed');
    return {
      source, lines, suggestions, options, canPlot,
      plottings: plottings.map(p => {
        const inv = invs.get(p.warehouseBinInventoryId);
        const bin = c.bin(inv?.warehouseBinId);
        const batch = c.batch(p.batchId);
        const item = c.item(batch?.itemId);
        const line = putLines.find(x => x.plottingId === p.id && x.activeKey === 1);
        return {
          id: p.id, sourceLineId: p.sourceTransactionId, binId: bin?.id ?? 0, binCode: bin?.code ?? '', warehouseCode: c.warehouse(bin?.warehouseId)?.code ?? '',
          itemCode: item?.code ?? '', itemName: item?.name ?? '', batchCode: batch?.batchCode ?? '', amount: p.amount, unitCode: c.baseUnitCode(item?.id),
          status: p.status, cancelReason: p.cancelReason, reservedByName: c.personName(p.reservedBy), reservedAt: p.reservedAt,
          putAwayNumber: line ? putAways.find(x => x.id === line.putAwayId)?.documentNumber ?? null : null,
        };
      }).sort((a, b) => b.id - a.id),
    };
  }

  /** Saves plottings as planned: their room counts as taken at once. */
  async save(headerType: PlottingSourceHeaderType, headerId: number, plans: Array<{ sourceLineId: number; binId: number; amount: number }>) {
    await this.requirePermission('plotting.manage');
    const [c, picture] = await Promise.all([catalogService.load(), stockService.picture()]);
    const { source, lines } = await this.sourceLines(headerType, headerId, c);
    if (headerType !== 'production_group_usage' && source.status !== 'signed') throw new AppError('Plotting.Source.NotSigned');
    const ho = headerType === 'handover' ? await this.data.get(Handover, headerId) : null;
    const sheet = headerType === 'production_group_usage' ? await this.data.get(ProductionGroupUsage, headerId) : null;
    await this.data.transaction(async () => {
      for (const plan of plans) {
        const line = lines.find(l => l.sourceLineId === plan.sourceLineId);
        if (!line) throw new AppError('Plotting.NotFound');
        ValidationManager.assert(plan.amount > 0, 'Plotting.Amount.MustBePositive');
        if (plan.amount > line.open + 1e-9) throw new AppError('Plotting.Amount.MoreThanOpen');
        const option = this.candidateBins(line, ho?.toWarehouseId ?? null, c, picture, sheet?.productionId ?? null).find(o => o.binId === plan.binId);
        if (!option) throw new AppError(c.bin(plan.binId)?.active === false ? 'Plotting.Bin.Inactive' : 'Plotting.Bin.WrongWarehouse');
        if (option.room !== null && plan.amount > option.room + 1e-9) throw new AppError('Plotting.Bin.NoRoom', { room: option.room });
        const inv = await stockService.inventoryFor(plan.binId, line.batchId);
        const plotting = Plotting.create({
          warehouseBinInventoryId: inv.id, batchId: line.batchId, amount: round(plan.amount), reservedBy: this.actorId(), reservedAt: this.now(),
          sourceTransactionId: line.sourceLineId, sourceTransactionType: line.sourceLineType, sourceHeaderId: headerId, sourceHeaderType: headerType, status: 'planned',
        });
        ValidationManager.assertValid(plotting);
        const saved = await this.data.insert(plotting);
        picture.plottings.push(saved);
        if (!picture.inventories.some(i => i.id === inv.id)) picture.inventories.push(inv);
        line.open = round(line.open - plan.amount);
      }
    });
    await this.log('plotting.create', headerType, headerId, `Plotting ${plans.length} baris untuk ${source.documentNumber}`);
  }

  /** A plan that cannot be done is cancelled with a reason (kept in history) and plotted again. */
  async cancel(plottingId: number, reason: string) {
    await this.requirePermission('plotting.manage');
    const p = await this.data.get(Plotting, plottingId);
    if (p.status !== 'planned') throw new AppError('Plotting.NotPlanned');
    const active = (await this.data.list(PutAwayDetail, { plotting_id: plottingId })).find(l => l.activeKey === 1);
    if (active) throw new AppError('Plotting.NotPlanned');
    p.assign({ status: 'cancelled', cancelReason: reason });
    ValidationManager.assertValid(p);
    await this.data.update(p, { status: 'cancelled', cancelReason: reason });
    await this.log('plotting.cancel', 'plotting', plottingId, `Membatalkan plotting: ${reason}`);
  }

  /** Every document with lines to plot or plans waiting for put away. */
  async sources(): Promise<PlottingSourceRow[]> {
    const c = await catalogService.load();
    const locationId = this.locationId();
    const [incomings, handovers, sheets, plottings] = await Promise.all([
      this.data.list(Incoming, { location_id: locationId, status: 'signed' }), this.data.list(Handover, { location_id: locationId, status: 'signed' }),
      this.data.list(ProductionGroupUsage, { location_id: locationId }), this.data.list(Plotting),
    ]);
    const rows: PlottingSourceRow[] = [];
    const add = async (headerType: PlottingSourceHeaderType, headerId: number) => {
      const own = plottings.filter(p => p.sourceHeaderType === headerType && p.sourceHeaderId === headerId);
      const { source, lines } = await this.sourceLines(headerType, headerId, c, own);
      if (!lines.length) return;
      rows.push({ ...source, lineCount: lines.length, openLines: lines.filter(l => l.open > 0).length, plannedCount: own.filter(p => p.status === 'planned').length, putAwayCount: own.filter(p => p.status === 'put_away').length });
    };
    for (const i of incomings) await add('incoming', i.id);
    for (const h of handovers.filter(h => !h.isOutbound)) await add('handover', h.id);
    for (const s of sheets) await add('production_group_usage', s.id);
    return rows.sort((a, b) => (b.openLines - a.openLines) || (b.plannedCount - a.plannedCount) || b.headerId - a.headerId);
  }
}

export const plottingService = new PlottingService();

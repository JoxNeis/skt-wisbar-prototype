// Day sheet (production_group_usages): what each production group took from staging (usage), what was unfit
// (reject), lost in production (waste) and brought back unused (return). The sheet itself has no stock effect;
// returns are plotted and put away into the staging warehouse, and that is when stock rises.
import { BaseService } from '@/services/base/BaseService';
import { documentService, type DocumentMeta } from '@/services/document/DocumentService';
import { stockService } from '@/services/stock/StockService';
import { catalogService } from '@/services/reference/CatalogService';
import type { Catalog } from '@/services/reference/Catalog';
import { permissionService } from '@/services/authentication/PermissionService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { BarcodeManager } from '@/managers/BarcodeManager';
import { ProductionGroupUsage } from '@/models/entities/production/ProductionGroupUsage';
import { ProductionGroupUsageDetail } from '@/models/entities/production/ProductionGroupUsageDetail';
import { ProductionGroupReject } from '@/models/entities/production/ProductionGroupReject';
import { ProductionGroupWaste } from '@/models/entities/production/ProductionGroupWaste';
import { ProductionGroupReturn } from '@/models/entities/production/ProductionGroupReturn';
import type { UsagePart } from '@/models/entities/production/UsagePart';
import { Plotting } from '@/models/entities/stock/Plotting';
import { ProductionReturn } from '@/models/entities/request/ProductionReturn';
import { ProductionReject } from '@/models/entities/request/ProductionReject';
import { round3, sum } from '@/utils/format';

export type PartKind = 'reject' | 'waste' | 'return';

const PART_MODEL = { reject: ProductionGroupReject, waste: ProductionGroupWaste, return: ProductionGroupReturn };

export interface UsageLineView {
  id: number;
  groupId: number;
  groupLabel: string;
  batchId: number;
  batchCode: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  boxCount: number | null;
  amount: number;
  unitOfMeasurementId: number;
  unitCode: string;
  base: number;
  baseUnitCode: string;
  takenByName: string;
  givenByName: string;
  remarks: string | null;
  occurredAt: string;
  rejected: number;
  wasted: number;
  returned: number;
}

export interface PartView {
  id: number;
  kind: PartKind;
  usageLineId: number;
  batchCode: string;
  itemName: string;
  groupLabel: string;
  amount: number;
  unitCode: string;
  base: number;
  remarks: string | null;
  byName: string;
  receivedByName: string | null;
  occurredAt: string;
  plotted: number;
  putAway: number;
}

export interface StagingBatch {
  batchId: number;
  batchCode: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  unitCode: string;
  current: number;
  demoLabel: string;
}

export interface DaySheetView {
  productionId: number;
  productionName: string;
  date: string;
  sheet: ProductionGroupUsage | null;
  meta: DocumentMeta | null;
  usages: UsageLineView[];
  parts: PartView[];
  stagingBatches: StagingBatch[];
  returnBatches: StagingBatch[];
  groups: Array<{ id: number; label: string; members: Array<{ id: number; name: string }> }>;
  stagingStaff: Array<{ id: number; name: string }>;
  canManage: boolean;
  canRecord: boolean;
  canPlot: boolean;
  returnsToPlot: number;
  productionReturnId: number | null;
  productionRejectIds: number[];
}

export interface UsageInput {
  groupId: number;
  batchId: number;
  boxCount: number | null;
  amount: number;
  unitOfMeasurementId: number;
  takenBy: number;
  givenBy: number;
  remarks: string | null;
}

export interface PartInput {
  usageLineId: number;
  amount: number;
  unitOfMeasurementId: number;
  remarks: string | null;
  returnedBy: number | null;
  receivedBy: number | null;
}

export class ProductionUsageService extends BaseService {
  private async batchesIn(warehouseId: number | undefined, c: Catalog): Promise<StagingBatch[]> {
    if (!warehouseId) return [];
    const picture = await stockService.picture();
    const map = new Map<number, StagingBatch>();
    for (const inv of picture.inventories) {
      if (inv.currentAmount <= 0 || c.bin(inv.warehouseBinId)?.warehouseId !== warehouseId) continue;
      const batch = c.batch(inv.batchId);
      const item = c.item(batch?.itemId);
      if (!batch || !item) continue;
      const row = map.get(batch.id) ?? {
        batchId: batch.id, batchCode: batch.batchCode, itemId: item.id, itemCode: item.code, itemName: item.name, unitCode: c.baseUnitCode(item.id), current: 0,
        demoLabel: BarcodeManager.formatBoxLabel(item.code, batch.batchCode, batch.productionDate, 1, c.factor(item.id, c.unitsOfItem(item.id)[1]?.id ?? item.unitOfMeasurementId) ?? 1, c.unitCode(c.unitsOfItem(item.id)[1]?.id ?? item.unitOfMeasurementId)),
      };
      row.current = round3(row.current + inv.currentAmount);
      map.set(batch.id, row);
    }
    return [...map.values()];
  }

  async forDay(productionId: number, date: string): Promise<DaySheetView> {
    const c = await catalogService.load();
    const sheet = (await this.data.list(ProductionGroupUsage, { production_id: productionId, usage_date: date })).find(s => s.activeKey === 1 && !s.isDeleted) ?? null;
    const [usages, rejects, wastes, returns, plottings] = sheet ? await Promise.all([
      this.data.list(ProductionGroupUsageDetail, { production_group_usage_id: sheet.id }), this.data.list(ProductionGroupReject, { production_group_usage_id: sheet.id }),
      this.data.list(ProductionGroupWaste, { production_group_usage_id: sheet.id }), this.data.list(ProductionGroupReturn, { production_group_usage_id: sheet.id }),
      this.data.list(Plotting, { source_header_id: sheet.id, source_header_type: 'production_group_usage' }),
    ]) : [[], [], [], [], []] as [ProductionGroupUsageDetail[], ProductionGroupReject[], ProductionGroupWaste[], ProductionGroupReturn[], Plotting[]];
    const groupLabel = (id: number) => c.groups.get(id)?.label ?? '';
    const baseOf = (usage: ProductionGroupUsageDetail | undefined, p: UsagePart) => (usage ? c.toBase(c.batch(usage.batchId)?.itemId ?? 0, p.unitOfMeasurementId, p.amount) : 0);
    const usageViews: UsageLineView[] = usages.map(u => {
      const batch = c.batch(u.batchId);
      const item = c.item(batch?.itemId);
      const partsBase = (rows: UsagePart[]) => sum(rows.filter(r => r.productionGroupUsageDetailId === u.id), r => baseOf(u, r));
      return {
        id: u.id, groupId: u.productionGroupId, groupLabel: groupLabel(u.productionGroupId), batchId: u.batchId, batchCode: batch?.batchCode ?? '', itemId: item?.id ?? 0,
        itemCode: item?.code ?? '', itemName: item?.name ?? '', boxCount: u.boxCount, amount: u.amount, unitOfMeasurementId: u.unitOfMeasurementId, unitCode: c.unitCode(u.unitOfMeasurementId),
        base: c.toBase(item?.id ?? 0, u.unitOfMeasurementId, u.amount), baseUnitCode: c.baseUnitCode(item?.id), takenByName: c.personName(u.takenBy), givenByName: c.personName(u.givenBy),
        remarks: u.remarks, occurredAt: u.occurredAt, rejected: partsBase(rejects), wasted: partsBase(wastes), returned: partsBase(returns),
      };
    });
    const parts: PartView[] = [];
    const addParts = (kind: PartKind, rows: UsagePart[]) => {
      for (const r of rows) {
        const u = usages.find(x => x.id === r.productionGroupUsageDetailId);
        const batch = c.batch(u?.batchId);
        const own = plottings.filter(p => p.sourceTransactionId === r.id);
        parts.push({
          id: r.id, kind, usageLineId: r.productionGroupUsageDetailId, batchCode: batch?.batchCode ?? '', itemName: c.item(batch?.itemId)?.name ?? '', groupLabel: groupLabel(u?.productionGroupId ?? 0),
          amount: r.amount, unitCode: c.unitCode(r.unitOfMeasurementId), base: baseOf(u, r), remarks: r.remarks,
          byName: c.personName(r instanceof ProductionGroupReturn ? r.returnedBy : (r as ProductionGroupReject).recordedBy),
          receivedByName: r instanceof ProductionGroupReturn ? c.personName(r.receivedBy) : null, occurredAt: r.occurredAt,
          plotted: sum(own.filter(p => p.status !== 'cancelled'), p => p.amount), putAway: sum(own.filter(p => p.status === 'put_away'), p => p.amount),
        });
      }
    };
    addParts('reject', rejects); addParts('waste', wastes); addParts('return', returns);
    const groups = [...c.groups.values()].filter(g => g.productionId === productionId).map(g => ({
      id: g.id, label: g.label, members: c.members.filter(m => m.productionGroupId === g.id && m.isValidOn(date)).map(m => ({ id: m.employeeId, name: c.personName(m.employeeId) })),
    }));
    const [canManage, canRecord, canPlot] = await Promise.all([permissionService.has('day_sheet.manage'), permissionService.has('day_sheet.record'), permissionService.has('plotting.manage')]);
    const [prs, rjs] = await Promise.all([this.data.list(ProductionReturn, { production_id: productionId, production_date: date }), this.data.list(ProductionReject, { production_id: productionId })]);
    return {
      productionId, productionName: c.productions.get(productionId)?.label ?? '', date, sheet, meta: sheet ? await documentService.meta(sheet, c) : null,
      usages: usageViews, parts, stagingBatches: await this.batchesIn(c.productionWarehouse(productionId, 'staging')?.id, c),
      returnBatches: await this.batchesIn(c.productionWarehouse(productionId, 'return')?.id, c),
      groups, stagingStaff: c.employeesWithJobdesk('STG-STF', this.locationId(), date).map(p => ({ id: p.id, name: p.name })),
      canManage, canRecord, canPlot, returnsToPlot: round3(sum(parts.filter(p => p.kind === 'return'), p => p.base - p.plotted)),
      productionReturnId: prs.find(p => p.activeKey === 1 && !p.isDeleted)?.id ?? null,
      productionRejectIds: rjs.filter(r => !r.isDeleted && r.createdAt?.slice(0, 10) === date).map(r => r.id),
    };
  }

  /** One active day sheet per production per day. */
  async open(productionId: number, date: string): Promise<number> {
    await this.requirePermission('day_sheet.manage');
    const existing = (await this.data.list(ProductionGroupUsage, { production_id: productionId, usage_date: date })).find(s => s.activeKey === 1 && !s.isDeleted);
    if (existing) throw new AppError('DaySheet.AlreadyOpen');
    const sheet = await documentService.createDraft(ProductionGroupUsage.create({ productionId, usageDate: date }));
    return sheet.id;
  }

  /** Step 1 of a usage scan: the box label of a batch in staging. */
  async resolveBox(sheetId: number, labelText: string): Promise<{ batchId: number; batchCode: string; itemCode: string; itemName: string; amount: number | null; unitOfMeasurementId: number; unitCode: string; boxNumber: string | null }> {
    const sheet = await this.data.get(ProductionGroupUsage, sheetId);
    const c = await catalogService.load();
    const label = BarcodeManager.parseBoxLabel(labelText);
    if (!label) throw new AppError('Incoming.Scan.UnknownItem');
    const staging = await this.batchesIn(c.productionWarehouse(sheet.productionId, 'staging')?.id, c);
    const found = staging.find(b => BarcodeManager.labelMatches(label, b.itemCode, b.batchCode));
    if (!found) throw new AppError('DaySheet.Batch.NotInStaging');
    const unit = label.unitCode ? c.unitsOfItem(found.itemId).find(u => u.code.toLowerCase() === label.unitCode!.toLowerCase()) : undefined;
    const unitId = unit?.id ?? c.item(found.itemId)!.unitOfMeasurementId;
    return { batchId: found.batchId, batchCode: found.batchCode, itemCode: found.itemCode, itemName: found.itemName, amount: label.amount, unitOfMeasurementId: unitId, unitCode: c.unitCode(unitId), boxNumber: label.boxNumber };
  }

  async addUsage(sheetId: number, input: UsageInput) {
    await this.requirePermission('day_sheet.record');
    const [c, sheet] = await Promise.all([catalogService.load(), this.data.get(ProductionGroupUsage, sheetId)]);
    documentService.assertDraft(sheet);
    if (c.groups.get(input.groupId)?.productionId !== sheet.productionId) throw new AppError('DaySheet.Group.OtherProduction');
    if (!c.isMember(input.groupId, input.takenBy, sheet.usageDate)) throw new AppError('DaySheet.Member.NotInGroup');
    const itemId = c.batch(input.batchId)?.itemId ?? 0;
    c.toBase(itemId, input.unitOfMeasurementId, input.amount);
    await documentService.addLine(sheet, ProductionGroupUsageDetail.create({
      productionGroupUsageId: sheetId, productionId: sheet.productionId, productionGroupId: input.groupId, batchId: input.batchId, boxCount: input.boxCount,
      amount: input.amount, unitOfMeasurementId: input.unitOfMeasurementId, takenBy: input.takenBy, givenBy: input.givenBy, remarks: input.remarks,
    }));
  }

  /** A reject, waste or return part of a usage line on the same day sheet; parts never exceed the usage. */
  async addPart(sheetId: number, kind: PartKind, input: PartInput) {
    await this.requirePermission('day_sheet.record');
    const [c, sheet, usage] = await Promise.all([catalogService.load(), this.data.get(ProductionGroupUsage, sheetId), this.data.get(ProductionGroupUsageDetail, input.usageLineId)]);
    if (kind !== 'return') documentService.assertDraft(sheet);
    else if (sheet.status === 'reversed' || sheet.isDeleted) documentService.assertDraft(sheet);
    if (usage.productionGroupUsageId !== sheetId) throw new AppError('DaySheet.Part.MoreThanUsage');
    const itemId = c.batch(usage.batchId)?.itemId ?? 0;
    const usageBase = c.toBase(itemId, usage.unitOfMeasurementId, usage.amount);
    const all = (await Promise.all([ProductionGroupReject, ProductionGroupWaste, ProductionGroupReturn].map(m => this.data.list(m as typeof ProductionGroupReject, { production_group_usage_detail_id: usage.id })))).flat() as UsagePart[];
    const used = sum(all, p => c.toBase(itemId, p.unitOfMeasurementId, p.amount));
    if (used + c.toBase(itemId, input.unitOfMeasurementId, input.amount) > usageBase + 1e-9) throw new AppError('DaySheet.Part.MoreThanUsage');
    const base = { productionGroupUsageId: sheetId, productionGroupUsageDetailId: usage.id, amount: input.amount, unitOfMeasurementId: input.unitOfMeasurementId, remarks: input.remarks };
    const part = kind === 'return'
      ? ProductionGroupReturn.create({ ...base, returnedBy: input.returnedBy ?? usage.takenBy, receivedBy: input.receivedBy ?? this.actorId() })
      : PART_MODEL[kind].create({ ...base, recordedBy: this.actorId() });
    ValidationManager.assertValid(part);
    // returns may be recorded and put away during the day, also once the sheet is signed
    if (sheet.status === 'unsigned') await documentService.addLine(sheet, part);
    else { part.transactionHeaderId = sheet.id; part.transactionHeaderType = 'production_group_usage'; part.occurredAt = this.now(); await this.data.insert(part); }
  }

  async removeLine(sheetId: number, kind: PartKind | 'usage', lineId: number) {
    const sheet = await this.data.get(ProductionGroupUsage, sheetId);
    documentService.assertDraft(sheet);
    if (kind === 'usage') {
      for (const m of [ProductionGroupReject, ProductionGroupWaste, ProductionGroupReturn]) {
        if ((await this.data.list(m as typeof ProductionGroupReject, { production_group_usage_detail_id: lineId })).length) throw new AppError('DaySheet.Part.MoreThanUsage');
      }
      await this.data.remove(ProductionGroupUsageDetail, lineId);
      return;
    }
    if (kind === 'return' && (await this.data.list(Plotting, { source_transaction_id: lineId, source_transaction_type: 'production_group_return' })).some(p => p.status !== 'cancelled')) {
      throw new AppError('Plotting.NotPlanned');
    }
    await this.data.remove(PART_MODEL[kind] as typeof ProductionGroupReject, lineId);
  }

  async beforeSign(id: number) {
    const usages = await this.data.list(ProductionGroupUsageDetail, { production_group_usage_id: id });
    ValidationManager.assert(usages.length > 0, 'Document.NoLines');
  }
}

export const productionUsageService = new ProductionUsageService();

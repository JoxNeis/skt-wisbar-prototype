// What is where: stock per bin × batch, the warehouse map, bin designations and batch quality.
import { BaseService } from '@/services/base/BaseService';
import { stockService } from '@/services/stock/StockService';
import { catalogService } from '@/services/reference/CatalogService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import { Batch } from '@/models/entities/item/Batch';
import { WarehouseBin } from '@/models/entities/facility/WarehouseBin';
import { WarehouseBinDesignation } from '@/models/entities/facility/WarehouseBinDesignation';
import type { BinType, QualityStatus, WarehouseType } from '@/models/enums';
import { addDays, daysBetween, round3, sum } from '@/utils/format';

export type ExpiryState = 'ok' | 'near' | 'expired' | null;
export type FillState = 'empty' | 'room' | 'nearly' | 'full' | 'over' | 'nolimit' | 'inactive';

export interface StockRow {
  inventoryId: number;
  warehouseId: number;
  warehouseCode: string;
  warehouseType: WarehouseType;
  binId: number;
  binCode: string;
  binType: BinType;
  batchId: number;
  batchCode: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  brandName: string;
  unitCode: string;
  amount: number;
  pallets: number;
  reserved: number;
  available: number;
  plannedIn: number;
  expiryDate: string | null;
  daysLeft: number | null;
  expiry: ExpiryState;
  qualityStatus: QualityStatus;
  filledAt: string | null;
}

export interface BinView {
  id: number;
  code: string;
  name: string;
  warehouseId: number;
  hall: string | null;
  column: string | null;
  position: string | null;
  type: BinType;
  isActive: boolean;
  sortSequence: number;
  maximumPalletAmount: number;
  stockTotal: number;
  pallets: number;
  unitCode: string;
  itemCodes: string[];
  designations: Array<{ id: number; itemId: number; itemCode: string; itemName: string; maximumAmount: number; unitCode: string; room: number | null; validFrom: string | null; validUntil: string | null }>;
  percent: number | null;
  fill: FillState;
  plannedIn: number;
  reserved: number;
  worstExpiry: ExpiryState;
  rows: StockRow[];
}

export interface BatchRow {
  id: number;
  batchCode: string;
  itemId: number;
  itemCode: string;
  itemName: string;
  originName: string;
  productionDate: string | null;
  expiryDate: string | null;
  qualityStatus: QualityStatus;
  stock: number;
  unitCode: string;
  bins: string[];
}

export const NEAR_EXPIRY_DAYS = 30;

export class InventoryService extends BaseService {
  expiryOf(date: string | null): { daysLeft: number | null; expiry: ExpiryState } {
    if (!date) return { daysLeft: null, expiry: null };
    const daysLeft = daysBetween(this.today(), date);
    return { daysLeft, expiry: daysLeft < 0 ? 'expired' : daysLeft <= NEAR_EXPIRY_DAYS ? 'near' : 'ok' };
  }

  async stock(includeEmpty = false): Promise<StockRow[]> {
    const [c, picture] = await Promise.all([catalogService.load(), stockService.picture()]);
    const locationId = this.locationId();
    const rows: StockRow[] = [];
    for (const inv of picture.inventories) {
      if (!includeEmpty && inv.currentAmount <= 0) continue;
      const bin = c.bin(inv.warehouseBinId);
      const wh = c.warehouse(bin?.warehouseId);
      if (!bin || !wh || wh.locationId !== locationId) continue;
      const batch = c.batch(inv.batchId)!;
      const item = c.item(batch.itemId)!;
      const reserved = sum(picture.allocations.filter(a => a.warehouseBinInventoryId === inv.id), a => a.amount);
      rows.push({
        inventoryId: inv.id, warehouseId: wh.id, warehouseCode: wh.code, warehouseType: wh.warehouseType, binId: bin.id, binCode: bin.code, binType: bin.type,
        batchId: batch.id, batchCode: batch.batchCode, itemId: item.id, itemCode: item.code, itemName: item.name, brandName: c.brands.get(item.brandId)?.name ?? '',
        unitCode: c.baseUnitCode(item.id), amount: inv.currentAmount, pallets: inv.currentPalletAmount, reserved, available: round3(inv.currentAmount - reserved),
        plannedIn: sum(picture.plottings.filter(p => p.warehouseBinInventoryId === inv.id), p => p.amount),
        expiryDate: batch.expiryDate, ...this.expiryOf(batch.expiryDate), qualityStatus: batch.qualityStatus, filledAt: inv.filledAt,
      });
    }
    return rows.sort((a, b) => a.warehouseCode.localeCompare(b.warehouseCode) || a.binCode.localeCompare(b.binCode, undefined, { numeric: true }));
  }

  async warehouses() {
    const c = await catalogService.load();
    return c.warehousesAt(this.locationId()).map(w => ({ id: w.id, code: w.code, name: w.name, warehouseType: w.warehouseType, binCount: c.binsOf(w.id).length }));
  }

  async map(warehouseId: number): Promise<BinView[]> {
    const [c, picture, rows] = await Promise.all([catalogService.load(), stockService.picture(), this.stock(true)]);
    const date = this.today();
    return c.binsOf(warehouseId).map(b => {
      const mine = rows.filter(r => r.binId === b.id);
      const withStock = mine.filter(r => r.amount > 0);
      const designations = c.designationsOfBin(b.id, date).map(d => ({
        id: d.id, itemId: d.itemId, itemCode: c.item(d.itemId)?.code ?? '', itemName: c.item(d.itemId)?.name ?? '', maximumAmount: d.maximumAmount, unitCode: c.baseUnitCode(d.itemId),
        room: stockService.roomLeft(c, picture, b.id, d.itemId, date), validFrom: d.validFrom, validUntil: d.validUntil,
      }));
      const total = round3(sum(withStock, r => r.amount));
      const max = designations.reduce((a, d) => a + d.maximumAmount, 0);
      const percent = max > 0 ? Math.round((total / max) * 100) : null;
      const units = [...new Set(withStock.map(r => r.unitCode))];
      const worst: ExpiryState = withStock.some(r => r.expiry === 'expired') ? 'expired' : withStock.some(r => r.expiry === 'near') ? 'near' : withStock.length ? 'ok' : null;
      return {
        id: b.id, code: b.code, name: b.name, warehouseId: b.warehouseId, hall: b.hall, column: b.column, position: b.position, type: b.type, isActive: b.active, sortSequence: b.sortSequence,
        maximumPalletAmount: b.maximumPalletAmount, stockTotal: total, pallets: sum(withStock, r => r.pallets), unitCode: units.length === 1 ? units[0] : '',
        itemCodes: [...new Set(withStock.map(r => r.itemCode))], designations, percent,
        fill: !b.active ? 'inactive' : total <= 0 ? 'empty' : percent === null ? 'nolimit' : percent > 100 ? 'over' : percent >= 100 ? 'full' : percent >= 80 ? 'nearly' : 'room',
        plannedIn: sum(mine, r => r.plannedIn) + sum(picture.plottings.filter(p => !mine.some(r => r.inventoryId === p.warehouseBinInventoryId) && picture.inventories.find(i => i.id === p.warehouseBinInventoryId)?.warehouseBinId === b.id), p => p.amount),
        reserved: sum(mine, r => r.reserved), worstExpiry: worst, rows: withStock,
      };
    });
  }

  async batches(): Promise<BatchRow[]> {
    const [c, rows, all] = await Promise.all([catalogService.load(), this.stock(), this.data.list(Batch)]);
    return all.map(b => {
      const mine = rows.filter(r => r.batchId === b.id);
      return {
        id: b.id, batchCode: b.batchCode, itemId: b.itemId, itemCode: c.item(b.itemId)?.code ?? '', itemName: c.item(b.itemId)?.name ?? '', originName: c.orgName(b.originOrganizationId),
        productionDate: b.productionDate, expiryDate: b.expiryDate, qualityStatus: b.qualityStatus, stock: sum(mine, r => r.amount), unitCode: c.baseUnitCode(b.itemId), bins: mine.map(r => r.binCode),
      };
    }).sort((a, b) => b.id - a.id);
  }

  /** Quality control: on_hold blocks the batch in every bin; rejected is never usable. */
  async setQuality(batchId: number, status: QualityStatus) {
    await this.requirePermission('batch.quality');
    const b = await this.data.get(Batch, batchId);
    await this.data.update(b, { qualityStatus: status });
    await this.log('batch.quality', 'batch', batchId, `Status kualitas ${b.batchCode} menjadi ${status}`);
  }

  async designate(binId: number, itemId: number, maximumAmount: number, validFrom: string | null) {
    await this.requirePermission('bin_designation.manage');
    const d = WarehouseBinDesignation.create({ warehouseBinId: binId, itemId, maximumAmount, validFrom: validFrom ?? this.today(), designatedBy: this.actorId() });
    ValidationManager.assertValid(d);
    await this.data.insert(d);
    await this.log('designation.create', 'warehouse_bin', binId, `Designasi bin untuk item #${itemId}, maks ${maximumAmount}`);
  }

  /** Ends a designation (valid_until = yesterday); the history stays. */
  async endDesignation(designationId: number) {
    await this.requirePermission('bin_designation.manage');
    const d = await this.data.get(WarehouseBinDesignation, designationId);
    const today = this.today();
    // one that started today is withdrawn (soft delete); an older one ends yesterday, so it no longer counts today
    if (d.validFrom && d.validFrom.slice(0, 10) >= today) await this.data.remove(WarehouseBinDesignation, d.id);
    else await this.data.update(d, { validUntil: addDays(today, -1) });
  }

  async setBinActive(binId: number, active: boolean) {
    await this.requirePermission('master_data.manage');
    const bin = await this.data.get(WarehouseBin, binId);
    if (!bin) throw new AppError('WarehouseBin.NotFound');
    await this.data.update(bin, { isActive: active ? 1 : 0 });
  }
}

export const inventoryService = new InventoryService();

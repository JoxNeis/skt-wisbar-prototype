// Bin stock: one balance per bin × batch (warehouse_bin_inventories), changed only by signed stock lines.
// Also the room left in a bin (for plotting) and the stock available to allocate.
import { BaseService } from '@/services/base/BaseService';
import { AppError } from '@/managers/AppError';
import { WarehouseBinInventory } from '@/models/entities/facility/WarehouseBinInventory';
import { Allocation } from '@/models/entities/stock/Allocation';
import { Plotting } from '@/models/entities/stock/Plotting';
import type { StockMovementDetail } from '@/models/entities/stock/StockMovementDetail';
import type { Catalog } from '@/services/reference/Catalog';
import { round3 } from '@/utils/format';

export interface StockPicture {
  inventories: WarehouseBinInventory[];
  allocations: Allocation[];
  plottings: Plotting[];
}

export class StockService extends BaseService {
  async picture(): Promise<StockPicture> {
    const [inventories, allocations, plottings] = await Promise.all([
      this.data.list(WarehouseBinInventory), this.data.list(Allocation, { status: 'reserved' }), this.data.list(Plotting, { status: 'planned' }),
    ]);
    return { inventories, allocations, plottings };
  }

  /** The bin inventory of a bin × batch, created with 0 stock the first time. */
  async inventoryFor(binId: number, batchId: number): Promise<WarehouseBinInventory> {
    const found = await this.data.first(WarehouseBinInventory, { warehouse_bin_id: binId, batch_id: batchId });
    if (found) return found;
    return this.data.insert(WarehouseBinInventory.create({ warehouseBinId: binId, batchId, currentAmount: 0, currentPalletAmount: 0 }));
  }

  /**
   * Applies signed stock lines to the bin inventories: in raises, out lowers. Stock can never go negative and
   * pallets need stock. filled_at is set when a bin inventory goes above zero (FIFO), depleted_at when it hits zero.
   */
  async apply(lines: StockMovementDetail[], reverse = false): Promise<void> {
    const at = this.now();
    for (const line of lines) {
      const inv = await this.data.get(WarehouseBinInventory, line.warehouseBinInventoryId);
      const sign = (line.type === 'in') !== reverse ? 1 : -1;
      const before = inv.currentAmount;
      const after = round3(before + sign * line.amount);
      if (after < 0) throw new AppError('Stock.NegativeStock', { inventoryId: inv.id, before, change: sign * line.amount });
      const pallets = Math.max(0, inv.currentPalletAmount + sign * (line.palletCount ?? 0));
      await this.data.update(inv, {
        currentAmount: after,
        currentPalletAmount: after > 0 ? pallets : 0,
        filledAt: before <= 0 && after > 0 ? at : inv.filledAt,
        depletedAt: after <= 0 && before > 0 ? at : inv.depletedAt,
      });
    }
  }

  /**
   * Room left for an item in a bin (fn_warehouse_bin_room):
   * designation maximum (valid now) − current stock of the item in the bin − planned plottings of the item into it.
   * null = the bin has no designation for the item (no limit).
   */
  roomLeft(catalog: Catalog, picture: StockPicture, binId: number, itemId: number, date: string): number | null {
    const d = catalog.designation(binId, itemId, date);
    if (!d) return null;
    const ofItem = (batchId: number) => catalog.batch(batchId)?.itemId === itemId;
    const invs = picture.inventories.filter(i => i.warehouseBinId === binId && ofItem(i.batchId));
    const ids = new Set(invs.map(i => i.id));
    const stock = invs.reduce((a, i) => a + i.currentAmount, 0);
    const planned = picture.plottings.filter(p => p.takesRoom && ids.has(p.warehouseBinInventoryId)).reduce((a, p) => a + p.amount, 0);
    return round3(d.maximumAmount - stock - planned);
  }

  /** Stock in a bin inventory not yet reserved by an allocation. */
  available(picture: StockPicture, inventoryId: number, excludeAllocationIds: number[] = []): number {
    const inv = picture.inventories.find(i => i.id === inventoryId);
    if (!inv) return 0;
    const reserved = picture.allocations.filter(a => a.warehouseBinInventoryId === inventoryId && a.holdsStock && !excludeAllocationIds.includes(a.id)).reduce((a, x) => a + x.amount, 0);
    return round3(inv.currentAmount - reserved);
  }

  /** Total stock of a bin (all batches). */
  binTotal(picture: StockPicture, binId: number): number {
    return round3(picture.inventories.filter(i => i.warehouseBinId === binId).reduce((a, i) => a + i.currentAmount, 0));
  }
}

export const stockService = new StockService();

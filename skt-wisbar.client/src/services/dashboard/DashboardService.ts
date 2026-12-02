// The opening screen: counters, the person's tasks, today's production, warehouse occupancy and expiry.
import { BaseService } from '@/services/base/BaseService';
import { taskService, type Task } from './TaskService';
import { deliveryNoteService } from '@/services/inbound/DeliveryNoteService';
import { inventoryService, type StockRow } from '@/services/inventory/InventoryService';
import { catalogService } from '@/services/reference/CatalogService';
import { ProductionGroupUsage } from '@/models/entities/production/ProductionGroupUsage';
import { ProductionOrder } from '@/models/entities/request/ProductionOrder';
import { Production } from '@/models/entities/facility/Production';
import type { DocumentStatus, RequestStatus } from '@/models/enums';
import { addDays, sum } from '@/utils/format';

export interface DashboardData {
  kpis: { waiting: number; deliveriesToday: number; toReceive: number; late: number; toSign: number; toPlot: number; nearExpiry: number };
  tasks: Task[];
  production: Array<{
    productionId: number;
    name: string;
    daySheet: { id: number; number: string; status: DocumentStatus; usages: number } | null;
    orders: Array<{ id: number; number: string; date: string; status: DocumentStatus; requestStatus: RequestStatus }>;
  }>;
  occupancy: Array<{ warehouseId: number; code: string; name: string; percent: number | null; note: string }>;
  expiry: StockRow[];
}

export class DashboardService extends BaseService {
  async load(): Promise<DashboardData> {
    const today = this.today();
    const locationId = this.locationId();
    const [tasks, notes, stock, , productions, sheets, orders, warehouses] = await Promise.all([
      taskService.mine(), deliveryNoteService.list(), inventoryService.stock(), catalogService.load(), this.data.list(Production, { location_id: locationId }),
      this.data.list(ProductionGroupUsage, { usage_date: today }), this.data.list(ProductionOrder, { location_id: locationId }), inventoryService.warehouses(),
    ]);
    const inbound = notes.filter(n => n.direction === 'in' && n.status === 'signed');
    const deliveriesToday = inbound.filter(n => n.estimatedArrivalDate === today);
    const occupancy = [];
    for (const w of warehouses) {
      const bins = await inventoryService.map(w.id);
      const designated = bins.filter(b => b.designations.length);
      const max = sum(designated.flatMap(b => b.designations), d => d.maximumAmount);
      const used = sum(designated, b => b.stockTotal);
      const holding = bins.filter(b => b.stockTotal > 0).length;
      occupancy.push({ warehouseId: w.id, code: w.code, name: w.name, percent: max > 0 ? Math.round((used / max) * 100) : null, note: `${holding} dari ${bins.length} bin berisi${max > 0 ? '' : ' · tanpa designasi maksimum'}` });
    }
    return {
      kpis: {
        waiting: tasks.length, deliveriesToday: deliveriesToday.length, toReceive: deliveriesToday.filter(n => n.state === 'expected' || n.state === 'late').length,
        late: inbound.filter(n => n.state === 'late').length, toSign: tasks.filter(t => t.kind === 'sign').length, toPlot: tasks.filter(t => t.kind === 'plot').length,
        nearExpiry: stock.filter(s => s.expiry === 'near' || s.expiry === 'expired').length,
      },
      tasks,
      production: productions.map(p => {
        const sheet = sheets.find(s => s.productionId === p.id && s.activeKey === 1 && !s.isDeleted);
        return {
          productionId: p.id, name: p.name,
          daySheet: sheet ? { id: sheet.id, number: sheet.documentNumber, status: sheet.status, usages: 0 } : null,
          orders: orders.filter(o => o.productionId === p.id && !o.isDeleted && o.productionDate >= today && o.productionDate <= addDays(today, 1)).map(o => ({ id: o.id, number: o.documentNumber, date: o.productionDate, status: o.status, requestStatus: o.requestStatus })),
        };
      }),
      occupancy,
      expiry: stock.filter(s => s.expiry === 'near' || s.expiry === 'expired').sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0)).slice(0, 8),
    };
  }
}

export const dashboardService = new DashboardService();

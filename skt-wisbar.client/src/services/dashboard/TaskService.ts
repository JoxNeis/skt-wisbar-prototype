// Everything waiting for the signed-in person, oldest first: documents to sign, rejected drafts to fix, and
// the next floor step of each flow they may do.
import { BaseService } from '@/services/base/BaseService';
import { permissionService } from '@/services/authentication/PermissionService';
import { catalogService } from '@/services/reference/CatalogService';
import { plottingService } from '@/services/inbound/PlottingService';
import { putAwayService } from '@/services/inbound/PutAwayService';
import { deliveryNoteService } from '@/services/inbound/DeliveryNoteService';
import { DocumentHeader } from '@/models/entities/document/DocumentHeader';
import { TransactionHeaderSignOff } from '@/models/entities/document/TransactionHeaderSignOff';
import { Employee } from '@/models/entities/account/Employee';
import { Request } from '@/models/entities/request/Request';
import { RequestDetail } from '@/models/entities/request/RequestDetail';
import { Allocation } from '@/models/entities/stock/Allocation';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import { Picking } from '@/models/entities/stock/Picking';
import { Handover } from '@/models/entities/request/Handover';
import { ProductionGroupUsage } from '@/models/entities/production/ProductionGroupUsage';
import { Production } from '@/models/entities/facility/Production';
import { HEADER_LABEL } from '@/models/documentTypes';
import type { HeaderType, PlottingSourceHeaderType } from '@/models/enums';

export type TaskKind = 'sign' | 'fix' | 'receive' | 'plot' | 'put_away' | 'allocate' | 'pick' | 'handover' | 'day_sheet';

export interface TaskTarget {
  kind: 'document' | 'plotting' | 'put_away' | 'incoming_new' | 'day_sheet';
  type?: HeaderType;
  id?: number;
  sourceType?: PlottingSourceHeaderType;
  productionId?: number;
  date?: string;
}

export interface Task {
  id: string;
  kind: TaskKind;
  title: string;
  documentNumber: string;
  action: string;
  waitingSince: string;
  target: TaskTarget;
  review: boolean;
}

class RequestRow extends Request {
  static override readonly resource: string = 'requests';
}

export class TaskService extends BaseService {
  async mine(): Promise<Task[]> {
    const me = this.actorId();
    const locationId = this.locationId();
    const today = this.today();
    const has = (code: Parameters<typeof permissionService.has>[0]) => permissionService.has(code);
    const [drafts, employees, signOffs, c] = await Promise.all([
      this.data.list(DocumentHeader, { location_id: locationId, status: 'unsigned' }), this.data.list(Employee), this.data.list(TransactionHeaderSignOff), catalogService.load(),
    ]);
    const tasks: Task[] = [];
    const supervisorOf = (id: number) => employees.find(e => e.id === id)?.supervisorId ?? null;

    for (const d of drafts) {
      const label = HEADER_LABEL[d.transactionHeaderType];
      const last = signOffs.filter(s => s.transactionHeaderId === d.id).sort((a, b) => b.signedAt.localeCompare(a.signedAt))[0];
      if (supervisorOf(d.createdBy) === me && d.createdBy !== me) {
        tasks.push({ id: `sign-${d.id}`, kind: 'sign', title: `Tanda tangani ${label.toLowerCase()} dari ${c.personName(d.createdBy)}`, documentNumber: d.documentNumber, action: 'Tanda tangani', waitingSince: d.updatedAt ?? d.createdAt ?? today, target: { kind: 'document', type: d.transactionHeaderType, id: d.id }, review: true });
      }
      if (d.createdBy === me && last?.decision === 'rejected') {
        tasks.push({ id: `fix-${d.id}`, kind: 'fix', title: `${label} ditolak ${c.personName(last.signedBy)}: ${last.remarks ?? ''}`, documentNumber: d.documentNumber, action: 'Perbaiki', waitingSince: last.signedAt, target: { kind: 'document', type: d.transactionHeaderType, id: d.id }, review: false });
      }
    }

    if (await has('incoming.manage')) {
      for (const n of await deliveryNoteService.list()) {
        if (n.direction === 'in' && (n.state === 'expected' || n.state === 'late') && n.estimatedArrivalDate <= today) {
          tasks.push({ id: `recv-${n.id}`, kind: 'receive', title: `Terima kiriman ${n.fromName}${n.state === 'late' ? ' (terlambat)' : ''}`, documentNumber: n.deliveryNumber, action: 'Terima', waitingSince: `${n.estimatedArrivalDate}T00:00:00Z`, target: { kind: 'incoming_new', id: n.id }, review: false });
        }
      }
    }
    if (await has('plotting.manage')) {
      for (const s of await plottingService.sources()) if (s.openLines > 0 && (s.status === 'signed' || s.headerType === 'production_group_usage')) {
        tasks.push({ id: `plot-${s.headerType}-${s.headerId}`, kind: 'plot', title: `Plotting ${s.typeLabel.toLowerCase()} ${s.label}`, documentNumber: s.documentNumber, action: 'Plotting', waitingSince: s.date ?? today, target: { kind: 'plotting', sourceType: s.headerType, id: s.headerId }, review: false });
      }
    }
    if ((await has('floor.scan')) || (await has('put_away.manage'))) {
      for (const r of await putAwayService.list()) if (r.tasksOpen > 0) {
        tasks.push({ id: `pa-${r.headerType}-${r.headerId}`, kind: 'put_away', title: `Put away ${r.tasksOpen} plotting dari ${r.documentNumber}`, documentNumber: r.putAwayNumber ?? r.documentNumber, action: 'Put away', waitingSince: r.date ?? today, target: { kind: 'put_away', sourceType: r.headerType, id: r.headerId }, review: false });
      }
    }
    const requests = (await this.data.list(RequestRow, { location_id: locationId, status: 'signed' })).filter(r => r.requestStatus === 'open' || r.requestStatus === 'in_progress');
    if (requests.length) {
      const [details, allocations, pickLines] = await Promise.all([this.data.list(RequestDetail), this.data.list(Allocation), this.data.list(PickingDetail)]);
      const canAllocate = await has('allocation.manage');
      const canPick = (await has('floor.scan')) || (await has('picking.manage'));
      for (const r of requests) {
        const label = HEADER_LABEL[r.transactionHeaderType];
        const mine = allocations.filter(a => a.requestId === r.id);
        const open = details.filter(d => d.requestId === r.id).some(d => d.baseAmount - mine.filter(a => a.requestDetailId === d.id && a.status !== 'released').reduce((x, a) => x + a.amount, 0) > 1e-9);
        if (canAllocate && open) tasks.push({ id: `alloc-${r.id}`, kind: 'allocate', title: `Alokasikan stok untuk ${label.toLowerCase()}`, documentNumber: r.documentNumber, action: 'Alokasi', waitingSince: r.updatedAt ?? today, target: { kind: 'document', type: r.transactionHeaderType, id: r.id }, review: false });
        const toPick = mine.filter(a => a.status === 'reserved' && !pickLines.some(l => l.allocationId === a.id && l.activeKey === 1));
        if (canPick && toPick.length) tasks.push({ id: `pick-${r.id}`, kind: 'pick', title: `Picking ${toPick.length} bin untuk ${label.toLowerCase()}`, documentNumber: r.documentNumber, action: 'Picking', waitingSince: toPick[0].reservedAt, target: { kind: 'document', type: r.transactionHeaderType, id: r.id }, review: false });
      }
    }
    if (await has('handover.manage')) {
      const [pickings, handovers] = await Promise.all([this.data.list(Picking, { location_id: locationId, status: 'signed' }), this.data.list(Handover)]);
      for (const p of pickings) if (!handovers.some(h => h.pickingId === p.id && h.activeKey === 1 && !h.isDeleted)) {
        const req = requests.find(r => r.id === p.requestId);
        if (!req) continue;
        tasks.push({ id: `ho-${p.id}`, kind: 'handover', title: `Serah terima hasil picking ${p.documentNumber}`, documentNumber: req.documentNumber, action: 'Handover', waitingSince: p.updatedAt ?? today, target: { kind: 'document', type: req.transactionHeaderType, id: req.id }, review: false });
      }
    }
    if (await has('day_sheet.manage')) {
      const [productions, sheets] = await Promise.all([this.data.list(Production, { location_id: locationId }), this.data.list(ProductionGroupUsage, { usage_date: today })]);
      for (const p of productions) if (!sheets.some(s => s.productionId === p.id && s.activeKey === 1 && !s.isDeleted)) {
        tasks.push({ id: `lh-${p.id}`, kind: 'day_sheet', title: `Buka lembar harian ${p.name}`, documentNumber: today, action: 'Buka', waitingSince: `${today}T00:00:00Z`, target: { kind: 'day_sheet', productionId: p.id, date: today }, review: false });
      }
    }
    return tasks.sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));
  }
}

export const taskService = new TaskService();

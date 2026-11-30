// How far each request line is: reserved → picked → handed over → put away at the destination (or handed to
// the driver for an outbound). Also keeps requests.status (fulfilment) up to date.
import { BaseService } from '@/services/base/BaseService';
import { documentService } from '@/services/document/DocumentService';
import { Request } from '@/models/entities/request/Request';
import { RequestDetail } from '@/models/entities/request/RequestDetail';
import { Allocation } from '@/models/entities/stock/Allocation';
import { Picking } from '@/models/entities/stock/Picking';
import { PickingDetail } from '@/models/entities/stock/PickingDetail';
import { Handover } from '@/models/entities/request/Handover';
import { HandoverDetail } from '@/models/entities/request/HandoverDetail';
import { Plotting } from '@/models/entities/stock/Plotting';
import type { RequestStatus } from '@/models/enums';
import { round3, sum } from '@/utils/format';

export interface LineProgress {
  requestDetailId: number;
  base: number;
  reserved: number;
  picked: number;
  handedOver: number;
  putAway: number;
  delivered: number;
  /** still to allocate: base − reserved − picked */
  open: number;
}

export interface RequestProgress {
  request: Request;
  details: RequestDetail[];
  allocations: Allocation[];
  pickings: Picking[];
  pickingLines: PickingDetail[];
  handovers: Handover[];
  handoverLines: HandoverDetail[];
  plottings: Plotting[];
  lines: LineProgress[];
}

export class RequestProgressService extends BaseService {
  async progress(requestId: number): Promise<RequestProgress> {
    const request = await documentService.typed<Request>(requestId);
    const [details, allocations, pickings, pickingLines, handovers] = await Promise.all([
      this.data.list(RequestDetail, { request_id: requestId }), this.data.list(Allocation, { request_id: requestId }),
      this.data.list(Picking, { request_id: requestId }), this.data.list(PickingDetail, { request_id: requestId }), this.data.list(Handover, { request_id: requestId }),
    ]);
    const handoverLines = (await Promise.all(handovers.map(h => this.data.list(HandoverDetail, { handover_id: h.id })))).flat();
    const plottings = await this.data.list(Plotting, { source_transaction_type: 'handover_detail', source_transaction_id: handoverLines.map(l => l.id) });
    const signedPicking = new Set(pickings.filter(p => p.isSigned).map(p => p.id));
    const signedHandover = new Set(handovers.filter(h => h.isSigned).map(h => h.id));
    const isOutbound = request.transactionHeaderType === 'outbound';
    const lines = details.map(d => {
      const allocs = allocations.filter(a => a.requestDetailId === d.id);
      const reserved = sum(allocs.filter(a => a.status === 'reserved'), a => a.amount);
      const picks = pickingLines.filter(p => p.activeKey === 1 && allocs.some(a => a.id === p.allocationId));
      const picked = sum(picks.filter(p => signedPicking.has(p.pickingId)), p => p.amount);
      const pickedDraft = sum(picks.filter(p => !signedPicking.has(p.pickingId)), p => p.amount);
      const hos = handoverLines.filter(h => h.activeKey === 1 && picks.some(p => p.id === h.pickingDetailId));
      const handedOver = sum(hos.filter(h => signedHandover.has(h.handoverId)), h => h.baseAmount);
      const putAway = sum(plottings.filter(p => p.status === 'put_away' && hos.some(h => h.id === p.sourceTransactionId)), p => p.amount);
      const reservedNotDrafted = round3(reserved);
      return {
        requestDetailId: d.id, base: d.baseAmount, reserved: reservedNotDrafted, picked: round3(picked + pickedDraft), handedOver, putAway,
        delivered: isOutbound ? handedOver : putAway, open: round3(Math.max(0, d.baseAmount - reservedNotDrafted - picked - pickedDraft)),
      };
    });
    return { request, details, allocations, pickings, pickingLines, handovers, handoverLines, plottings, lines };
  }

  /** open → in_progress once anything is allocated; completed once every line is delivered. */
  async refresh(requestId: number): Promise<RequestStatus> {
    const p = await this.progress(requestId);
    const r = p.request;
    if (r.requestStatus === 'cancelled' || r.requestStatus === 'completed') return r.requestStatus;
    const done = p.lines.length > 0 && p.lines.every(l => l.delivered + 1e-9 >= l.base);
    const started = p.allocations.length > 0;
    const next: RequestStatus = done ? 'completed' : started ? 'in_progress' : 'open';
    if (next !== r.requestStatus) await this.data.update(r, { requestStatus: next });
    return next;
  }
}

export const requestProgressService = new RequestProgressService();

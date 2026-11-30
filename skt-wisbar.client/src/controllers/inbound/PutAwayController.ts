import { putAwayService, type PutAwayLineView, type PutAwayRow, type PutAwayView, type ScanTaskView } from '@/services/inbound/PutAwayService';
import { parseSourceType } from './PlottingController';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { PutAwayLineView, PutAwayRow, PutAwayView, ScanTaskView };

export interface ScanForm {
  label: unknown;
  binCode: unknown;
  amount: unknown;
  palletCount: unknown;
}

export const parseScan = (s: ScanForm) => ({
  label: V.requireText(s.label, 'label'), binCode: V.requireText(s.binCode, 'binCode'), amount: V.parseNumber(s.amount, 'amount'),
  palletCount: V.parseOptionalNumber(s.palletCount, 'palletCount'),
});

export class PutAwayController {
  list(): Promise<PutAwayRow[]> {
    return putAwayService.list();
  }

  forSource(type: unknown, id: unknown): Promise<PutAwayView> {
    return putAwayService.forSource(parseSourceType(type), V.parseId(id, 'id'));
  }

  /** The three fixed scan steps of one move: item label, bin, amount. */
  confirm(plottingId: unknown, scan: ScanForm) {
    return putAwayService.confirm(V.parseId(plottingId, 'plottingId'), parseScan(scan));
  }

  removeLine(lineId: unknown) {
    return putAwayService.removeLine(V.parseId(lineId, 'lineId'));
  }
}

export const putAwayController = new PutAwayController();

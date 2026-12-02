import { stockMovementService, type MoveView, type StockMovementFull, type StockMovementRow } from '@/services/movement/StockMovementService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { MoveView, StockMovementFull, StockMovementRow };

export class StockMovementController {
  list(): Promise<StockMovementRow[]> {
    return stockMovementService.list();
  }

  get(id: unknown): Promise<StockMovementFull> {
    return stockMovementService.get(V.parseId(id, 'id'));
  }

  create(remarks: unknown): Promise<number> {
    return stockMovementService.create(V.parseText(remarks));
  }

  /** Fixed scan steps of a bin move: item label, source bin, target bin, amount. */
  addMove(id: unknown, form: { label: unknown; fromBinCode: unknown; toBinCode: unknown; amount: unknown; palletCount: unknown }) {
    return stockMovementService.addMove(V.parseId(id, 'id'), {
      label: V.requireText(form.label, 'label'), fromBinCode: V.requireText(form.fromBinCode, 'binCode'), toBinCode: V.requireText(form.toBinCode, 'binCode'),
      amount: V.parseNumber(form.amount, 'amount'), palletCount: V.parseOptionalNumber(form.palletCount, 'palletCount'),
    });
  }

  removeMove(id: unknown, outLineId: unknown) {
    return stockMovementService.removeMove(V.parseId(id, 'id'), V.parseId(outLineId, 'lineId'));
  }
}

export const stockMovementController = new StockMovementController();

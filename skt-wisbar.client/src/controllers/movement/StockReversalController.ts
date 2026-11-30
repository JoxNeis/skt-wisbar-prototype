import { stockReversalService, type ReversalCandidate, type ReversalLineView, type StockReversalFull, type StockReversalRow } from '@/services/movement/StockReversalService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { ReversalCandidate, ReversalLineView, StockReversalFull, StockReversalRow };

export class StockReversalController {
  candidates(): Promise<ReversalCandidate[]> {
    return stockReversalService.candidates();
  }

  list(): Promise<StockReversalRow[]> {
    return stockReversalService.list();
  }

  get(id: unknown): Promise<StockReversalFull> {
    return stockReversalService.get(V.parseId(id, 'id'));
  }

  create(reversedHeaderId: unknown, reason: unknown): Promise<number> {
    return stockReversalService.create(V.parseId(reversedHeaderId, 'reversedTransactionHeaderId'), V.requireText(reason, 'reason'));
  }
}

export const stockReversalController = new StockReversalController();

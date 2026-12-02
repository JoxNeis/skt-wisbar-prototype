import { plottingService, type BinOption, type PlotSourceLine, type PlotSuggestion, type PlottingRow, type PlottingSourceRow, type PlottingView } from '@/services/inbound/PlottingService';
import { ValidationManager as V } from '@/managers/ValidationManager';
import { PLOTTING_SOURCE_HEADER_TYPES, type PlottingSourceHeaderType } from '@/models/enums';
import { AppError } from '@/managers/AppError';

export type { BinOption, PlotSourceLine, PlotSuggestion, PlottingRow, PlottingSourceRow, PlottingView };

export function parseSourceType(value: unknown): PlottingSourceHeaderType {
  if (!(PLOTTING_SOURCE_HEADER_TYPES as readonly string[]).includes(String(value))) throw new AppError('Request.SourceType.InvalidValue');
  return value as PlottingSourceHeaderType;
}

export class PlottingController {
  sources(): Promise<PlottingSourceRow[]> {
    return plottingService.sources();
  }

  forSource(type: unknown, id: unknown, excludeBinIds: number[] = []): Promise<PlottingView> {
    return plottingService.forSource(parseSourceType(type), V.parseId(id, 'id'), excludeBinIds);
  }

  save(type: unknown, id: unknown, plans: Array<{ sourceLineId: unknown; binId: unknown; amount: unknown }>) {
    return plottingService.save(parseSourceType(type), V.parseId(id, 'id'), plans.map(p => ({ sourceLineId: V.parseId(p.sourceLineId, 'sourceLineId'), binId: V.parseId(p.binId, 'binId'), amount: V.parseNumber(p.amount, 'amount') })));
  }

  cancel(plottingId: unknown, reason: unknown) {
    return plottingService.cancel(V.parseId(plottingId, 'plottingId'), V.requireText(reason, 'reason'));
  }
}

export const plottingController = new PlottingController();

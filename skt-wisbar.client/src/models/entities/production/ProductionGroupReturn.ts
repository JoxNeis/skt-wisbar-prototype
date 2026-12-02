import { UsagePart } from './UsagePart';
import type { LineType } from '@/models/enums';

/** production_group_returns: the unused part brought back; plotted and put away into staging bins. */
export class ProductionGroupReturn extends UsagePart {
  static override readonly resource: string = 'production_group_returns';
  static override readonly lineType: LineType = 'production_group_return';
  override transactionType: LineType = 'production_group_return';
  returnedBy = 0;
  receivedBy = 0;
}

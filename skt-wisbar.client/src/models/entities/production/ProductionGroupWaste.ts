import { UsagePart } from './UsagePart';
import type { LineType } from '@/models/enums';

/** production_group_wastes: the part lost during production. */
export class ProductionGroupWaste extends UsagePart {
  static override readonly resource: string = 'production_group_wastes';
  static override readonly lineType: LineType = 'production_group_waste';
  override transactionType: LineType = 'production_group_waste';
  recordedBy = 0;
}

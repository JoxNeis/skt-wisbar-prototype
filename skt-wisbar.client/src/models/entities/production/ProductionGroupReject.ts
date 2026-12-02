import { UsagePart } from './UsagePart';
import type { LineType } from '@/models/enums';

/** production_group_rejects: the unfit part of a usage. Recorded only; a production reject request moves it to quarantine. */
export class ProductionGroupReject extends UsagePart {
  static override readonly resource: string = 'production_group_rejects';
  static override readonly lineType: LineType = 'production_group_reject';
  override transactionType: LineType = 'production_group_reject';
  recordedBy = 0;
}

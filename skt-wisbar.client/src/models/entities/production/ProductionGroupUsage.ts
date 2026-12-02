import { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * production_group_usages: the day sheet of one production for one day: usage, reject, waste and return
 * per production group. No stock effect itself; only group returns go back into stock (plot + put away).
 */
export class ProductionGroupUsage extends TransactionHeader {
  static override readonly resource: string = 'production_group_usages';
  static override readonly headerType: HeaderType = 'production_group_usage';
  override transactionHeaderType: HeaderType = 'production_group_usage';
  productionId = 0;
  usageDate = '';
  activeKey: number | null = 1;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('ProductionGroupUsage').id('productionId', this.productionId).date('usageDate', this.usageDate).list];
  }
}

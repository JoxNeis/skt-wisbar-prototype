import { Transaction } from '@/models/entities/document/Transaction';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** Parent of the reject, waste and return lines: a part of one usage line on the same day sheet. */
export abstract class UsagePart extends Transaction {
  override transactionHeaderType: HeaderType = 'production_group_usage';
  productionGroupUsageId = 0;
  productionGroupUsageDetailId = 0;
  amount = 0;
  unitOfMeasurementId = 0;
  remarks: string | null = null;

  override validate(): string[] {
    return ValidationManager.for('UsagePart').id('productionGroupUsageDetailId', this.productionGroupUsageDetailId).positive('amount', this.amount).id('unitOfMeasurementId', this.unitOfMeasurementId).list;
  }
}

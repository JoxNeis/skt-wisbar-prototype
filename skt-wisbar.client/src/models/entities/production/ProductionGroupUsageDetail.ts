import { Transaction } from '@/models/entities/document/Transaction';
import type { HeaderType, LineType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_group_usage_details: material a group took from staging. taken_by must be a member that day. */
export class ProductionGroupUsageDetail extends Transaction {
  static override readonly resource: string = 'production_group_usage_details';
  static override readonly lineType: LineType = 'production_group_usage_detail';
  override transactionHeaderType: HeaderType = 'production_group_usage';
  override transactionType: LineType = 'production_group_usage_detail';
  productionGroupUsageId = 0;
  productionId = 0;
  productionGroupId = 0;
  batchId = 0;
  boxCount: number | null = null;
  amount = 0;
  unitOfMeasurementId = 0;
  takenBy = 0;
  givenBy = 0;
  remarks: string | null = null;

  override validate(): string[] {
    return ValidationManager.for('ProductionGroupUsageDetail').id('productionGroupId', this.productionGroupId).id('batchId', this.batchId).positive('amount', this.amount)
      .id('unitOfMeasurementId', this.unitOfMeasurementId).id('takenBy', this.takenBy).id('givenBy', this.givenBy)
      .check(this.boxCount === null || this.boxCount > 0, 'ProductionGroupUsageDetail.BoxCount.MustBePositive').list;
  }
}

import { Transaction } from '@/models/entities/document/Transaction';
import type { HeaderType, LineType, UnitType } from '@/models/enums';
import { round3 } from '@/utils/format';
import { ValidationManager } from '@/managers/ValidationManager';

/** weighings: boxes of an incoming line on the scale, for item types with need_weighing = 1. */
export class Weighing extends Transaction {
  static override readonly resource: string = 'weighings';
  static override readonly lineType: LineType = 'weighing';
  override transactionHeaderType: HeaderType = 'incoming';
  override transactionType: LineType = 'weighing';

  incomingId = 0;
  incomingDetailId = 0;
  boxCount = 1;
  writtenNetWeight = 0;
  writtenGrossWeight = 0;
  actualPackagingWeight = 0;
  actualGrossWeight = 0;
  weightUnitOfMeasurementId = 0;
  weightUnitType: UnitType = 'mass';
  moistureContent: number | null = null;
  remarks: string | null = null;
  weighedBy = 0;

  /** gross − packaging (a generated column) */
  get measuredNetWeight(): number {
    return round3(this.actualGrossWeight - this.actualPackagingWeight);
  }

  /** measured net − written net; negative = shortage (a generated column) */
  get netWeightVariance(): number {
    return round3(this.measuredNetWeight - this.writtenNetWeight);
  }

  override validate(): string[] {
    return ValidationManager.for('Weighing').id('incomingDetailId', this.incomingDetailId).positive('boxCount', this.boxCount)
      .nonNegative('writtenNetWeight', this.writtenNetWeight).nonNegative('actualPackagingWeight', this.actualPackagingWeight)
      .check(this.actualGrossWeight >= this.actualPackagingWeight, 'Weighing.GrossWeight.BelowPackaging')
      .check(this.writtenGrossWeight >= this.writtenNetWeight, 'Weighing.WrittenGross.BelowNet')
      .range('moistureContent', this.moistureContent, 0, 100).list;
  }
}

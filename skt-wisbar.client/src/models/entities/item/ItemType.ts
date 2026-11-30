import { CodedEntity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** item_types: the characteristics and rules of a material (default unit, shelf life, pallets, weighing). */
export class ItemType extends CodedEntity {
  static override readonly resource: string = 'item_types';
  defaultUnitOfMeasurementId = 0;
  defaultDaysToExpiry: number | null = null;
  /** 1 = stock is also counted in pallets */
  needPallet = 0;
  /** 1 = the item is weighed on arrival */
  needWeighing = 0;

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('ItemType').required('code', this.code).length('code', this.code, 1, 15).required('name', this.name)
        .id('defaultUnitOfMeasurementId', this.defaultUnitOfMeasurementId).nonNegative('defaultDaysToExpiry', this.defaultDaysToExpiry).list,
    ];
  }
}

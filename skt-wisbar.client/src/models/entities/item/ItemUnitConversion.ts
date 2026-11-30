import { SoftDeletableEntity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** item_unit_conversions: how many base units are in one of this unit (1 box = 25 kg → factor 25). */
export class ItemUnitConversion extends SoftDeletableEntity {
  static override readonly resource: string = 'item_unit_conversions';
  itemId = 0;
  unitOfMeasurementId = 0;
  factorToBase = 1;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('ItemUnitConversion').id('itemId', this.itemId).id('unitOfMeasurementId', this.unitOfMeasurementId).positive('factorToBase', this.factorToBase).list];
  }
}

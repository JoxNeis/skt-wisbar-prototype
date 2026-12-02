import { CodedEntity, isValidOn, type TimeBound } from '@/models/base/Model';
import type { ItemType } from './ItemType';
import { ValidationManager } from '@/managers/ValidationManager';

/** items: a material needed in production, built from a brand and an item type. */
export class Item extends CodedEntity implements TimeBound {
  static override readonly resource: string = 'items';
  static readonly MaxCodeLength = 15;
  static readonly MaxFaCodeLength = 63;

  brandId = 0;
  itemTypeId = 0;
  /** fixed-asset or alternate code */
  faCode: string | null = null;
  validFrom: string | null = null;
  validUntil: string | null = null;
  /** Base unit: every stock amount of this item is in this unit. */
  unitOfMeasurementId = 0;
  /** Shelf life; NULL = use the item type default. */
  daysToExpiry: number | null = null;

  isValidOn(date: string): boolean {
    return isValidOn(this, date);
  }

  /** Shelf life in days, falling back to the item type. */
  shelfLife(type: ItemType | undefined): number | null {
    return this.daysToExpiry ?? type?.defaultDaysToExpiry ?? null;
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Item').id('brandId', this.brandId).id('itemTypeId', this.itemTypeId).id('unitOfMeasurementId', this.unitOfMeasurementId)
        .required('code', this.code).length('code', this.code, 1, Item.MaxCodeLength).required('name', this.name)
        .length('faCode', this.faCode, 1, Item.MaxFaCodeLength).nonNegative('daysToExpiry', this.daysToExpiry)
        .order('validUntil', this.validFrom, this.validUntil).list,
    ];
  }
}

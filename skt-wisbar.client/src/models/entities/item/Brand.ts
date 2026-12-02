import { CodedEntity, isValidOn, type TimeBound } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** brands: the product brand made at a location; each brand has its own items. */
export class Brand extends CodedEntity implements TimeBound {
  static override readonly resource: string = 'brands';
  validFrom: string | null = null;
  validUntil: string | null = null;

  isValidOn(date: string): boolean {
    return isValidOn(this, date);
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Brand').required('code', this.code).length('code', this.code, 1, 15).required('name', this.name)
        .date('validFrom', this.validFrom).order('validUntil', this.validFrom, this.validUntil).list,
    ];
  }
}

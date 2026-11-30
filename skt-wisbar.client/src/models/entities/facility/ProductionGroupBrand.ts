import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_group_brands: which brands a group works on, per period. */
export class ProductionGroupBrand extends TimeBoundAssignment {
  static override readonly resource: string = 'production_group_brands';
  productionGroupId = 0;
  brandId = 0;
  administeredBy = 0;

  override validate(): string[] {
    return [...this.validity('ProductionGroupBrand'), ...ValidationManager.for('ProductionGroupBrand').id('productionGroupId', this.productionGroupId).id('brandId', this.brandId).list];
  }
}

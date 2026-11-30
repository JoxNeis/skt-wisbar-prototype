import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** location_brands: which brands a location handles, per date range (local date). */
export class LocationBrand extends TimeBoundAssignment {
  static override readonly resource: string = 'location_brands';
  locationId = 0;
  brandId = 0;
  administeredBy = 0;

  override validate(): string[] {
    return [...this.validity('LocationBrand'), ...ValidationManager.for('LocationBrand').id('locationId', this.locationId).id('brandId', this.brandId).list];
  }
}

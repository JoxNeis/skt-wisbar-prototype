import { CodedEntity } from '@/models/base/Model';
import type { FacilityType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** facilities: CTI parent of warehouses and productions, inside a location area. */
export abstract class Facility extends CodedEntity {
  static override readonly resource: string = 'facilities';
  locationAreaId = 0;
  /** copied from the area, for filtering */
  locationId = 0;
  facilityType: FacilityType = 'warehouse';

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Facility').id('locationAreaId', this.locationAreaId).required('code', this.code).length('code', this.code, 1, 15).required('name', this.name).list];
  }
}

import { CodedEntity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** location_areas: zones inside a location; they hold warehouses and productions. */
export class LocationArea extends CodedEntity {
  static override readonly resource: string = 'location_areas';
  locationId = 0;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('LocationArea').id('locationId', this.locationId).required('code', this.code).length('code', this.code, 1, 15).required('name', this.name).list];
  }
}

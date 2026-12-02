import { Organization } from './Organization';
import { LOCATION_TYPES, TIME_ZONES, type LocationType, type OrganizationType, type TimeZoneCode } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** locations: our own plants, where all stock movement is recorded. Business dates are local dates in time_zone. */
export class Location extends Organization {
  static override readonly resource: string = 'locations';
  override organizationType: OrganizationType = 'location';
  type: LocationType = 'inhouse';
  timeZone: TimeZoneCode = 'wib';

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Location').oneOf('type', this.type, LOCATION_TYPES).oneOf('timeZone', this.timeZone, TIME_ZONES).list];
  }
}

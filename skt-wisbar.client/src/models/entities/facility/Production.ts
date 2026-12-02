import { Facility } from './Facility';
import type { FacilityType } from '@/models/enums';

/** productions: a production facility; it owns staging and return warehouses and production groups. */
export class Production extends Facility {
  static override readonly resource: string = 'productions';
  override facilityType: FacilityType = 'production';
}

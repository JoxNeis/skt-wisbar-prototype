import { Facility } from './Facility';
import { WAREHOUSE_TYPES, type FacilityType, type WarehouseType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** warehouses: main (normal storage), production (serves a production) or quarantine (rejected stock only). */
export class Warehouse extends Facility {
  static override readonly resource: string = 'warehouses';
  override facilityType: FacilityType = 'warehouse';
  warehouseType: WarehouseType = 'main';

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('Warehouse').oneOf('warehouseType', this.warehouseType, WAREHOUSE_TYPES).list];
  }
}

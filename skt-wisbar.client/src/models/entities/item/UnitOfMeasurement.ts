import { CodedEntity } from '@/models/base/Model';
import { UNIT_TYPES, type UnitType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** unit_of_measurements: kg, pcs, box, roll … Count units include pcs, box, roll, sack and pallet. */
export class UnitOfMeasurement extends CodedEntity {
  static override readonly resource: string = 'unit_of_measurements';
  type: UnitType = 'count';

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('UnitOfMeasurement').required('code', this.code).length('code', this.code, 1, 30).required('name', this.name).oneOf('type', this.type, UNIT_TYPES).list];
  }
}

import { CodedEntity } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_groups: a working group of a production. */
export class ProductionGroup extends CodedEntity {
  static override readonly resource: string = 'production_groups';
  productionId = 0;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('ProductionGroup').id('productionId', this.productionId).required('code', this.code).required('name', this.name).list];
  }
}

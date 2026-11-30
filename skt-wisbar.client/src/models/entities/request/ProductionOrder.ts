import { Request } from './Request';
import type { HeaderType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** production_orders: material for a production day, from the main warehouse into the production staging warehouse. */
export class ProductionOrder extends Request {
  static override readonly resource: string = 'production_orders';
  static override readonly headerType: HeaderType = 'production_order';
  override transactionHeaderType: HeaderType = 'production_order';
  productionId = 0;
  productionDate = '';
  requiredAt: string | null = null;

  override validate(): string[] {
    return [...super.validate(), ...ValidationManager.for('ProductionOrder').id('productionId', this.productionId).date('productionDate', this.productionDate).list];
  }
}

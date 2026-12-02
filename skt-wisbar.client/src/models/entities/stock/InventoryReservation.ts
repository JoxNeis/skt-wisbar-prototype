import { Entity } from '@/models/base/Model';
import type { ReservationType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * inventory_reservations: CTI parent of plottings (room to put IN) and allocations (stock to take OUT).
 * Reservations are never deleted; they end through their status.
 */
export abstract class InventoryReservation extends Entity {
  static override readonly resource: string = 'inventory_reservations';
  reservationType: ReservationType = 'allocation';
  warehouseBinInventoryId = 0;
  /** copied from the bin inventory */
  batchId = 0;
  /** base unit */
  amount = 0;
  remarks: string | null = null;
  reservedBy = 0;
  reservedAt = '';

  override validate(): string[] {
    return ValidationManager.for('InventoryReservation').id('warehouseBinInventoryId', this.warehouseBinInventoryId).id('batchId', this.batchId).positive('amount', this.amount).id('reservedBy', this.reservedBy).list;
  }
}

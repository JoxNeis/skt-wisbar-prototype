import { SoftDeletableEntity } from '@/models/base/Model';
import { QUALITY_STATUSES, type QualityStatus } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** batches: one lot of an item, read from the box label. Item + origin + batch code is one batch. */
export class Batch extends SoftDeletableEntity {
  static override readonly resource: string = 'batches';
  itemId = 0;
  /** Vendor or sender (our own location for in-house batches) */
  originOrganizationId = 0;
  batchCode = '';
  productionDate: string | null = null;
  expiryDate: string | null = null;
  /** released = can be allocated; on_hold = blocked in every bin; rejected = never usable */
  qualityStatus: QualityStatus = 'released';
  administeredBy = 0;

  isExpired(onDate: string): boolean {
    return !!this.expiryDate && this.expiryDate.slice(0, 10) < onDate.slice(0, 10);
  }

  get isAllocatable(): boolean {
    return this.qualityStatus === 'released';
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('Batch').id('itemId', this.itemId).id('originOrganizationId', this.originOrganizationId)
        .required('batchCode', this.batchCode).length('batchCode', this.batchCode, 1, 63)
        .oneOf('qualityStatus', this.qualityStatus, QUALITY_STATUSES)
        .order('expiryDate', this.productionDate, this.expiryDate).list,
    ];
  }
}

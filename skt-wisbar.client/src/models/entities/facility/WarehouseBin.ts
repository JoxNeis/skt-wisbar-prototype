import { CodedEntity } from '@/models/base/Model';
import { BIN_TYPES, type BinType } from '@/models/enums';
import { ValidationManager } from '@/managers/ValidationManager';

/** warehouse_bins: the smallest stock location. The code is what staff scan (unique within the warehouse). */
export class WarehouseBin extends CodedEntity {
  static override readonly resource: string = 'warehouse_bins';
  warehouseId = 0;
  hall: string | null = null;
  column: string | null = null;
  position: string | null = null;
  /** fill order for automatic plotting (ascending) */
  sortSequence = 0;
  maximumPalletAmount = 0;
  type: BinType = 'storage';
  /** 0 stops new plottings and put aways */
  isActive = 1;

  get active(): boolean {
    return this.isActive === 1;
  }

  /** "Hall A · Col 01 · Pos 1" */
  get address(): string {
    return [this.hall && `Hall ${this.hall}`, this.column && `Kolom ${this.column}`, this.position && `Posisi ${this.position}`].filter(Boolean).join(' · ');
  }

  override validate(): string[] {
    return [
      ...super.validate(),
      ...ValidationManager.for('WarehouseBin').id('warehouseId', this.warehouseId).required('code', this.code).length('code', this.code, 1, 31)
        .nonNegative('sortSequence', this.sortSequence).nonNegative('maximumPalletAmount', this.maximumPalletAmount).oneOf('type', this.type, BIN_TYPES).list,
    ];
  }
}

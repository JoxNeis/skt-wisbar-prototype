import { SoftDeletableEntity, isValidOn, type TimeBound } from '@/models/base/Model';
import { ValidationManager } from '@/managers/ValidationManager';

/**
 * Parent of every time-bound link row (jobdesk assignments, permissions, group members, designations …).
 * An assignment is ended by setting valid_until, never by deleting it.
 */
export abstract class TimeBoundAssignment extends SoftDeletableEntity implements TimeBound {
  validFrom: string | null = null;
  validUntil: string | null = null;

  isValidOn(date: string): boolean {
    return isValidOn(this, date);
  }

  protected validity(entity: string): string[] {
    return ValidationManager.for(entity).date('validFrom', this.validFrom).order('validUntil', this.validFrom, this.validUntil).list;
  }
}

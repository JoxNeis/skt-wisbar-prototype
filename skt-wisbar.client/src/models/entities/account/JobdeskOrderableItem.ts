import { TimeBoundAssignment } from '@/models/base/TimeBoundAssignment';
import { ValidationManager } from '@/managers/ValidationManager';

/** jobdesk_orderable_items: items a jobdesk may put on a production order. */
export class JobdeskOrderableItem extends TimeBoundAssignment {
  static override readonly resource: string = 'jobdesk_orderable_items';
  jobdeskId = 0;
  itemId = 0;

  override validate(): string[] {
    return [...this.validity('JobdeskOrderableItem'), ...ValidationManager.for('JobdeskOrderableItem').id('jobdeskId', this.jobdeskId).id('itemId', this.itemId).list];
  }
}

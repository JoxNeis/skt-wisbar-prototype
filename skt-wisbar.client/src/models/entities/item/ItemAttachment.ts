import { SoftDeletableEntity } from '@/models/base/Model';

/** item_attachments: spec sheets and photos of an item. */
export class ItemAttachment extends SoftDeletableEntity {
  static override readonly resource: string = 'item_attachments';
  itemId = 0;
  attachmentId = 0;
}

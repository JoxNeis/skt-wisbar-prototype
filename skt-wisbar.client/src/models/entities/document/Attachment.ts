import { SoftDeletableEntity } from '@/models/base/Model';
import type { AttachmentFileType } from '@/models/enums';

/** attachments: uploaded file metadata and storage reference. */
export class Attachment extends SoftDeletableEntity {
  static override readonly resource: string = 'attachments';
  fileType: AttachmentFileType = 'document';
  fileAddress = '';
  fileName = '';
  fileExtension = '';
  mimeType: string | null = null;
  altText: string | null = null;
  byteSize = 0;
  validFrom = '';
  validUntil: string | null = null;
  checksumSha256: string | null = null;
  uploadedBy = 0;
}

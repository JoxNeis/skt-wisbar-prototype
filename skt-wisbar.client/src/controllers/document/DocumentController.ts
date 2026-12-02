// Signing, rejecting and deleting drafts, the same for every document type.
import { signingService } from '@/services/document/SigningService';
import { documentService, type DocumentLocation, type DocumentMeta, type SignOffView } from '@/services/document/DocumentService';
import { ValidationManager as V } from '@/managers/ValidationManager';

export type { DocumentLocation, DocumentMeta, SignOffView };

export class DocumentController {
  sign(id: unknown): Promise<void> {
    return signingService.sign(V.parseId(id, 'id'));
  }

  reject(id: unknown, remarks: unknown): Promise<void> {
    return signingService.reject(V.parseId(id, 'id'), V.requireText(remarks, 'remarks'));
  }

  locate(id: unknown): Promise<DocumentLocation> {
    return documentService.locate(V.parseId(id, 'id'));
  }

  deleteDraft(id: unknown): Promise<void> {
    return documentService.deleteDraft(V.parseId(id, 'id'));
  }

  attach(id: unknown, file: File): Promise<void> {
    return documentService.attach(V.parseId(id, 'id'), { fileName: file.name, mimeType: file.type || null, byteSize: file.size });
  }
}

export const documentController = new DocumentController();

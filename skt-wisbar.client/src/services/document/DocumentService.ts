// What every document shares: numbering, creating a draft, adding lines, the draft lock, sign-offs and
// deleting a draft. (Signing itself is in SigningService.)
import { BaseService } from '@/services/base/BaseService';
import { AppError } from '@/managers/AppError';
import { CryptoManager } from '@/managers/CryptoManager';
import { ValidationManager } from '@/managers/ValidationManager';
import { DocumentSequence } from '@/models/entities/document/DocumentSequence';
import { DocumentHeader } from '@/models/entities/document/DocumentHeader';
import { DocumentLine } from '@/models/entities/document/DocumentLine';
import { TransactionHeaderSignOff } from '@/models/entities/document/TransactionHeaderSignOff';
import type { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { Transaction } from '@/models/entities/document/Transaction';
import { Employee } from '@/models/entities/account/Employee';
import { HEADER_LABEL } from '@/models/documentTypes';
import { HEADER_MODEL, hasActiveKey } from '@/models/documentModels';
import type { HeaderType, PlottingSourceHeaderType, RequestType } from '@/models/enums';
import type { PutAway } from '@/models/entities/stock/PutAway';
import type { Picking } from '@/models/entities/stock/Picking';
import type { Handover } from '@/models/entities/request/Handover';
import type { ProductionGroupUsage } from '@/models/entities/production/ProductionGroupUsage';
import { Attachment } from '@/models/entities/document/Attachment';
import { TransactionAttachment } from '@/models/entities/document/TransactionAttachment';
import type { Catalog } from '@/services/reference/Catalog';
import { localDate } from '@/utils/format';

/** Where a document is shown: some documents live on the page of their parent (picking and handover on the request, put away on its source). */
export interface DocumentLocation {
  id: number;
  type: HeaderType;
  requestType?: RequestType;
  requestId?: number;
  sourceType?: PlottingSourceHeaderType;
  sourceId?: number;
  productionId?: number;
  date?: string;
}

export class DocumentService extends BaseService {
  /** The next number from document_sequences; the counter restarts when the period changes. */
  async nextNumber(type: HeaderType): Promise<string> {
    const seq = await this.data.first(DocumentSequence, { document_type: type });
    if (!seq) throw new AppError('Document.NoSequence', { type });
    const { sequence, number } = seq.next(localDate());
    await this.data.update(sequence, { currentPeriod: sequence.currentPeriod, currentValue: sequence.currentValue });
    return number;
  }

  /** Inserts a new draft: number issued, status unsigned, created by the signed-in user at the session location. */
  async createDraft<T extends TransactionHeader>(doc: T): Promise<T> {
    doc.uuid = CryptoManager.uuid();
    doc.locationId = this.locationId();
    doc.createdBy = this.actorId();
    doc.status = 'unsigned';
    doc.documentNumber = await this.nextNumber(doc.transactionHeaderType);
    ValidationManager.assertValid(doc);
    const saved = await this.data.insert(doc);
    await this.log('document.create', doc.transactionHeaderType, saved.id, `Membuat ${HEADER_LABEL[doc.transactionHeaderType].toLowerCase()} ${saved.documentNumber}`);
    return saved;
  }

  /** Lines can only be added, changed or removed while the document is an active draft. */
  assertDraft(doc: TransactionHeader) {
    if (doc.isDeleted) throw new AppError('Document.Deleted');
    if (doc.status !== 'unsigned') throw new AppError('Document.NotDraft', { status: doc.status });
  }

  async addLine<T extends Transaction>(doc: TransactionHeader, line: T): Promise<T> {
    this.assertDraft(doc);
    line.transactionHeaderId = doc.id;
    line.transactionHeaderType = doc.transactionHeaderType;
    if (!line.occurredAt) line.occurredAt = this.now();
    ValidationManager.assertValid(line);
    return this.data.insert(line);
  }

  async header(id: number): Promise<DocumentHeader> {
    const h = await this.data.find(DocumentHeader, id);
    if (!h) throw new AppError('Document.NotFound', { id });
    return h;
  }

  async headers(filter?: Record<string, string | number | null>): Promise<DocumentHeader[]> {
    return this.data.list(DocumentHeader, filter);
  }

  async lines(headerId: number): Promise<DocumentLine[]> {
    return this.data.list(DocumentLine, { transaction_header_id: headerId });
  }

  async signOffs(headerId?: number): Promise<TransactionHeaderSignOff[]> {
    return this.data.list(TransactionHeaderSignOff, headerId ? { transaction_header_id: headerId } : undefined);
  }

  /** The employee who signs this user's documents (employees.supervisor_id). */
  async supervisorOf(userId: number): Promise<number | null> {
    const e = await this.data.find(Employee, userId);
    return e?.supervisorId ?? null;
  }

  /** Soft-deletes a draft and its lines; its number is never reused. active_key becomes NULL. */
  async deleteDraft(headerId: number): Promise<void> {
    const doc = await this.header(headerId);
    if (doc.status !== 'unsigned') throw new AppError('Signing.DeleteSigned');
    await this.data.transaction(async () => {
      for (const l of await this.lines(headerId)) await this.data.remove(DocumentLine, l.id);
      await this.clearActiveKey(doc.transactionHeaderType, headerId);
      await this.data.remove(DocumentHeader, headerId);
    });
    await this.log('document.delete', doc.transactionHeaderType, headerId, `Menghapus draft ${doc.documentNumber}`);
  }

  /** Frees the "one active …" rules of a header: active_key = NULL on its subtype row. */
  async clearActiveKey(type: HeaderType, headerId: number) {
    if (!hasActiveKey(type)) return;
    const doc = new HEADER_MODEL[type]();
    doc.id = headerId;
    await this.data.update(doc, { activeKey: null } as Partial<Record<keyof TransactionHeader, unknown>>);
  }

  /** A document read as its own type (e.g. an Incoming), from its header id. */
  async typed<T extends TransactionHeader>(headerId: number): Promise<T> {
    const h = await this.header(headerId);
    return (await this.data.get(HEADER_MODEL[h.transactionHeaderType], headerId)) as T;
  }

  /** The page that shows a document. */
  async locate(headerId: number): Promise<DocumentLocation> {
    const h = await this.header(headerId);
    const type = h.transactionHeaderType;
    const at: DocumentLocation = { id: h.id, type };
    if (type === 'put_away') {
      const pa = await this.typed<PutAway>(h.id);
      return { ...at, sourceType: pa.sourceHeaderType, sourceId: pa.sourceHeaderId };
    }
    if (type === 'picking' || type === 'handover') {
      const doc = await this.typed<Picking | Handover>(h.id);
      const request = await this.header(doc.requestId);
      return { ...at, requestId: request.id, requestType: request.transactionHeaderType as RequestType };
    }
    if (type === 'production_group_usage') {
      const sheet = await this.typed<ProductionGroupUsage>(h.id);
      return { ...at, productionId: sheet.productionId, date: sheet.usageDate };
    }
    return at;
  }

  /** Whether this user can sign or reject the document. */
  async canSign(doc: TransactionHeader, userId: number): Promise<boolean> {
    if (doc.status !== 'unsigned' || doc.isDeleted || doc.createdBy === userId) return false;
    return (await this.supervisorOf(doc.createdBy)) === userId;
  }

  /** What every document screen shows about the document itself: creator, signer, sign-offs, attachments. */
  async meta(doc: TransactionHeader, catalog: Catalog): Promise<DocumentMeta> {
    const userId = this.actorId();
    const [signOffs, supervisorId, links, files] = await Promise.all([
      this.signOffs(doc.id), this.supervisorOf(doc.createdBy),
      this.data.list(TransactionAttachment, { transaction_header_id: doc.id }), this.data.list(Attachment),
    ]);
    const views: SignOffView[] = signOffs.sort((a, b) => a.signedAt.localeCompare(b.signedAt)).map(s => ({
      id: s.id, decision: s.decision, remarks: s.remarks, signedByName: catalog.personName(s.signedBy), signedAt: s.signedAt, hashKey: s.hashKey,
    }));
    const signed = views.find(v => v.decision === 'signed') ?? null;
    const lastRejection = !signed ? [...views].reverse().find(v => v.decision === 'rejected') ?? null : null;
    const fileById = new Map(files.map(f => [f.id, f]));
    return {
      id: doc.id, type: doc.transactionHeaderType, typeLabel: HEADER_LABEL[doc.transactionHeaderType], documentNumber: doc.documentNumber,
      status: doc.status, isDeleted: doc.isDeleted, remarks: doc.remarks, createdAt: doc.createdAt, createdBy: doc.createdBy,
      createdByName: catalog.personName(doc.createdBy), supervisorId, supervisorName: supervisorId ? catalog.personName(supervisorId) : null,
      isCreator: doc.createdBy === userId,
      canSign: doc.status === 'unsigned' && !doc.isDeleted && supervisorId === userId && doc.createdBy !== userId,
      signOffs: views, signed, lastRejection,
      attachments: links.map(l => fileById.get(l.attachmentId)).filter((f): f is Attachment => !!f).map(f => ({ id: f.id, fileName: f.fileName, byteSize: f.byteSize, uploadedAt: f.createdAt, uploadedByName: catalog.personName(f.uploadedBy) })),
    };
  }

  /** Files can be attached to a document at any time, also after signing (a photo of the signed paper). */
  async attach(headerId: number, file: { fileName: string; mimeType: string | null; byteSize: number }): Promise<void> {
    const ext = file.fileName.includes('.') ? file.fileName.split('.').pop()!.toLowerCase().slice(0, 15) : 'bin';
    await this.data.transaction(async () => {
      const a = await this.data.insert(Attachment.create({
        fileType: file.mimeType?.startsWith('image/') ? 'image' : 'document', fileAddress: `prototype://${CryptoManager.uuid()}/${file.fileName}`,
        fileName: file.fileName, fileExtension: ext, mimeType: file.mimeType, byteSize: Math.max(1, file.byteSize), validFrom: this.now(), uploadedBy: this.actorId(),
      }));
      await this.data.insert(TransactionAttachment.create({ transactionHeaderId: headerId, attachmentId: a.id }));
    });
  }
}

export interface SignOffView {
  id: number;
  decision: 'signed' | 'rejected';
  remarks: string | null;
  signedByName: string;
  signedAt: string;
  hashKey: string;
}

export interface AttachmentView {
  id: number;
  fileName: string;
  byteSize: number;
  uploadedAt: string | null;
  uploadedByName: string;
}

export interface DocumentMeta {
  id: number;
  type: HeaderType;
  typeLabel: string;
  documentNumber: string;
  status: TransactionHeader['status'];
  isDeleted: boolean;
  remarks: string | null;
  createdAt: string | null;
  createdBy: number;
  createdByName: string;
  supervisorId: number | null;
  supervisorName: string | null;
  isCreator: boolean;
  /** The signed-in user is the creator's supervisor and the document is a draft. */
  canSign: boolean;
  signOffs: SignOffView[];
  signed: SignOffView | null;
  /** The latest rejection while the document is still a draft: the creator has to fix it. */
  lastRejection: SignOffView | null;
  attachments: AttachmentView[];
}

export const documentService = new DocumentService();

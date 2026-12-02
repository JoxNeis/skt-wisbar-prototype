// Signing: a document is signed (or rejected) by the supervisor of the person who created it. A signed sign-off
// carries an HMAC of the signed content and locks the document; signing a stock document applies it to bin stock.
// A rejection needs remarks and leaves the document a draft for the creator to fix.
import { BaseService } from '@/services/base/BaseService';
import { documentService } from './DocumentService';
import { deliveryNoteService } from '@/services/inbound/DeliveryNoteService';
import { incomingService } from '@/services/inbound/IncomingService';
import { putAwayService } from '@/services/inbound/PutAwayService';
import { requestService } from '@/services/request/RequestService';
import { pickingService } from '@/services/request/PickingService';
import { handoverService } from '@/services/request/HandoverService';
import { productionUsageService } from '@/services/production/ProductionUsageService';
import { stockMovementService } from '@/services/movement/StockMovementService';
import { itemReclassificationService } from '@/services/movement/ItemReclassificationService';
import { stockReversalService } from '@/services/movement/StockReversalService';
import { AppError } from '@/managers/AppError';
import { CryptoManager } from '@/managers/CryptoManager';
import { ValidationManager } from '@/managers/ValidationManager';
import { TransactionHeaderSignOff } from '@/models/entities/document/TransactionHeaderSignOff';
import { DocumentHeader } from '@/models/entities/document/DocumentHeader';
import { HEADER_LABEL } from '@/models/documentTypes';
import type { HeaderType } from '@/models/enums';

interface Handler {
  beforeSign?: (id: number) => Promise<void>;
  afterSign?: (id: number) => Promise<void>;
}

const request: Handler = { beforeSign: id => requestService.beforeSign(id), afterSign: id => requestService.afterSign(id) };

const HANDLERS: Record<HeaderType, Handler> = {
  delivery_note: { beforeSign: id => deliveryNoteService.beforeSign(id) },
  incoming: { beforeSign: id => incomingService.beforeSign(id) },
  put_away: { beforeSign: id => putAwayService.beforeSign(id), afterSign: id => putAwayService.afterSign(id) },
  picking: { beforeSign: id => pickingService.beforeSign(id), afterSign: id => pickingService.afterSign(id) },
  handover: { beforeSign: id => handoverService.beforeSign(id), afterSign: id => handoverService.afterSign(id) },
  production_order: request, production_return: request, internal_transfer: request, outbound: request, production_reject: request,
  stock_movement: { beforeSign: id => stockMovementService.beforeSign(id), afterSign: id => stockMovementService.afterSign(id) },
  item_reclassification: { beforeSign: id => itemReclassificationService.beforeSign(id), afterSign: id => itemReclassificationService.afterSign(id) },
  stock_reversal: { beforeSign: id => stockReversalService.beforeSign(id), afterSign: id => stockReversalService.afterSign(id) },
  production_group_usage: { beforeSign: id => productionUsageService.beforeSign(id) },
};

export class SigningService extends BaseService {
  private async authorise(id: number): Promise<DocumentHeader> {
    const doc = await documentService.header(id);
    if (doc.isDeleted) throw new AppError('Document.Deleted');
    if (doc.status !== 'unsigned') throw new AppError('Signing.AlreadySigned');
    const me = this.actorId();
    if (doc.createdBy === me) throw new AppError('Signing.OwnDocument');
    const supervisor = await documentService.supervisorOf(doc.createdBy);
    if (!supervisor) throw new AppError('Signing.CreatorHasNoSupervisor');
    if (supervisor !== me) throw new AppError('Signing.NotSupervisor');
    return doc;
  }

  /** The content the HMAC covers: the document and every line as stored. */
  private async content(doc: DocumentHeader): Promise<string> {
    const typed = await documentService.typed(doc.id);
    const lines = await documentService.lines(doc.id);
    return JSON.stringify({ header: typed.toRow(), lines: lines.map(l => l.toRow()) });
  }

  async sign(id: number): Promise<void> {
    const doc = await this.authorise(id);
    await HANDLERS[doc.transactionHeaderType].beforeSign?.(id);
    await this.data.transaction(async () => {
      const hashKey = await CryptoManager.hmacSha256(await this.content(doc));
      await this.data.insert(TransactionHeaderSignOff.create({ transactionHeaderId: id, decision: 'signed', signedBy: this.actorId(), signedAt: this.now(), hashAlgorithm: 'hmac-sha256', hashKey }));
      await this.data.update(doc, { status: 'signed' });
      await HANDLERS[doc.transactionHeaderType].afterSign?.(id);
    });
    await this.log('document.sign', doc.transactionHeaderType, id, `Menandatangani ${HEADER_LABEL[doc.transactionHeaderType].toLowerCase()} ${doc.documentNumber}`);
  }

  async reject(id: number, remarks: string): Promise<void> {
    const doc = await this.authorise(id);
    const signOff = TransactionHeaderSignOff.create({
      transactionHeaderId: id, decision: 'rejected', remarks: remarks.trim() || null, signedBy: this.actorId(), signedAt: this.now(), hashAlgorithm: 'hmac-sha256',
      hashKey: await CryptoManager.hmacSha256(`${await this.content(doc)}#rejected#${Date.now()}`),
    });
    ValidationManager.assertValid(signOff);
    await this.data.insert(signOff);
    await this.log('document.reject', doc.transactionHeaderType, id, `Menolak ${doc.documentNumber}: ${remarks.trim()}`);
  }
}

export const signingService = new SigningService();

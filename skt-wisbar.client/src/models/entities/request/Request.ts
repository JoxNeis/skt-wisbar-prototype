import { TransactionHeader } from '@/models/entities/document/TransactionHeader';
import type { RequestStatus, RequestType } from '@/models/enums';

/**
 * requests: CTI parent of the five request types. Asks the warehouse to move material out of some bins to
 * somewhere else: request → allocation → picking → handover → plotting → put away (outbound stops at handover).
 * requestStatus is requests.status (fulfilment), which keeps changing after signing.
 */
export abstract class Request extends TransactionHeader {
  static override readonly resource: string = 'requests';
  requestStatus: RequestStatus = 'open';

  get requestType(): RequestType {
    return this.transactionHeaderType as RequestType;
  }

  /** Production orders ask for items (the warehouse picks the batch); every other type asks for batches. */
  get linesNeedBatch(): boolean {
    return this.transactionHeaderType !== 'production_order';
  }

  get isOpenForWork(): boolean {
    return this.isSigned && (this.requestStatus === 'open' || this.requestStatus === 'in_progress');
  }
}

// Records and audit: every document, every sign-off, the activity log and the system log.
import { BaseService } from '@/services/base/BaseService';
import { catalogService } from '@/services/reference/CatalogService';
import { DocumentHeader } from '@/models/entities/document/DocumentHeader';
import { TransactionHeaderSignOff } from '@/models/entities/document/TransactionHeaderSignOff';
import { ActivityLog } from '@/models/entities/logs/ActivityLog';
import { SystemLog } from '@/models/entities/logs/SystemLog';
import { HEADER_LABEL } from '@/models/documentTypes';
import type { DocumentStatus, HeaderType, LogSeverity, SignOffDecision } from '@/models/enums';

export interface DocumentRow {
  id: number;
  type: HeaderType;
  typeLabel: string;
  documentNumber: string;
  status: DocumentStatus;
  deleted: boolean;
  createdAt: string | null;
  createdByName: string;
  signedByName: string | null;
  signedAt: string | null;
  remarks: string | null;
}

export interface SignOffRow {
  id: number;
  headerId: number;
  type: HeaderType;
  typeLabel: string;
  documentNumber: string;
  decision: SignOffDecision;
  remarks: string | null;
  signedByName: string;
  signedAt: string;
  hashKey: string;
}

export interface ActivityRow { id: number; createdAt: string; actorName: string; action: string; entityType: string | null; entityId: number | null; description: string; outcome: string }
export interface SystemLogRow { id: number; occurredAt: string; severity: LogSeverity; eventName: string; operation: string | null; message: string; httpStatusCode: number | null; actorName: string; context: string | null }

export class RecordsService extends BaseService {
  async documents(): Promise<DocumentRow[]> {
    const [c, docs, signOffs] = await Promise.all([catalogService.load(), this.data.list(DocumentHeader, { location_id: this.locationId() }, true), this.data.list(TransactionHeaderSignOff, { decision: 'signed' })]);
    return docs.map(d => {
      const s = signOffs.find(x => x.transactionHeaderId === d.id);
      return {
        id: d.id, type: d.transactionHeaderType, typeLabel: HEADER_LABEL[d.transactionHeaderType], documentNumber: d.documentNumber, status: d.status, deleted: d.isDeleted,
        createdAt: d.createdAt, createdByName: c.personName(d.createdBy), signedByName: s ? c.personName(s.signedBy) : null, signedAt: s?.signedAt ?? null, remarks: d.remarks,
      };
    }).sort((a, b) => b.id - a.id);
  }

  async signOffs(): Promise<SignOffRow[]> {
    const [c, docs, signOffs] = await Promise.all([catalogService.load(), this.data.list(DocumentHeader, undefined, true), this.data.list(TransactionHeaderSignOff)]);
    return signOffs.map(s => {
      const d = docs.find(x => x.id === s.transactionHeaderId);
      return { id: s.id, headerId: s.transactionHeaderId, type: d?.transactionHeaderType ?? 'delivery_note', typeLabel: d ? HEADER_LABEL[d.transactionHeaderType] : '', documentNumber: d?.documentNumber ?? '', decision: s.decision, remarks: s.remarks, signedByName: c.personName(s.signedBy), signedAt: s.signedAt, hashKey: s.hashKey };
    }).sort((a, b) => b.signedAt.localeCompare(a.signedAt));
  }

  async activity(): Promise<ActivityRow[]> {
    const [c, rows] = await Promise.all([catalogService.load(), this.data.list(ActivityLog)]);
    return rows.map(r => ({ id: r.id, createdAt: r.createdAt, actorName: c.personName(r.actorUserId), action: r.action, entityType: r.entityType, entityId: r.entityId, description: r.description, outcome: r.outcome })).sort((a, b) => b.id - a.id);
  }

  async systemLogs(): Promise<SystemLogRow[]> {
    const [c, rows] = await Promise.all([catalogService.load(), this.data.list(SystemLog)]);
    return rows.map(r => ({ id: r.id, occurredAt: r.occurredAt, severity: r.severity, eventName: r.eventName, operation: r.operation, message: r.message, httpStatusCode: r.httpStatusCode, actorName: c.personName(r.actorUserId), context: r.context })).sort((a, b) => b.id - a.id);
  }
}

export const recordsService = new RecordsService();

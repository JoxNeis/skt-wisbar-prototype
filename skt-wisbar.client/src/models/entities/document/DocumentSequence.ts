import { SoftDeletableEntity } from '@/models/base/Model';
import type { HeaderType } from '@/models/enums';

/** document_sequences: numbering rule per document type, e.g. prefix INC + %y%m%d → INC261130000001. */
export class DocumentSequence extends SoftDeletableEntity {
  static override readonly resource: string = 'document_sequences';
  documentType: HeaderType | 'employee' = 'incoming';
  prefix = '';
  periodFormat: string | null = '%y%m%d';
  currentPeriod: string | null = null;
  currentValue = 0;
  paddingLength = 6;

  /** The period text for a local date, from a MySQL-style format (%Y %y %m %d). */
  periodOf(localDate: string): string {
    if (!this.periodFormat) return '';
    const [y, m, d] = localDate.split('-');
    return this.periodFormat.replace('%Y', y).replace('%y', y.slice(2)).replace('%m', m).replace('%d', d);
  }

  /** Next number; the counter restarts when the period changes. Returns the updated sequence and the number. */
  next(localDate: string): { sequence: DocumentSequence; number: string } {
    const period = this.periodOf(localDate);
    const s = this.clone();
    s.currentValue = s.currentPeriod === period ? s.currentValue + 1 : 1;
    s.currentPeriod = period;
    return { sequence: s, number: `${s.prefix}${period}${String(s.currentValue).padStart(s.paddingLength, '0')}` };
  }
}

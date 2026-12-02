import { recordsService, type ActivityRow, type DocumentRow, type SignOffRow, type SystemLogRow } from '@/services/records/RecordsService';

export type { ActivityRow, DocumentRow, SignOffRow, SystemLogRow };

export class RecordsController {
  documents(): Promise<DocumentRow[]> {
    return recordsService.documents();
  }

  signOffs(): Promise<SignOffRow[]> {
    return recordsService.signOffs();
  }

  activity(): Promise<ActivityRow[]> {
    return recordsService.activity();
  }

  systemLogs(): Promise<SystemLogRow[]> {
    return recordsService.systemLogs();
  }
}

export const recordsController = new RecordsController();

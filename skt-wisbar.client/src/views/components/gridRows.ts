import type { GridRowsApi } from 'enterract';

/** The rows still on the document (rows deleted in the grid are left out). */
export const liveRows = <T,>(api: GridRowsApi<T, undefined>): T[] => api.rows.filter(r => r.status !== 'deleted').map(r => r.data);

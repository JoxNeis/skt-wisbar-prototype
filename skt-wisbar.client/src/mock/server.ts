// In-browser stand-in for the ASP.NET API: a small REST router over the mock database.
//   GET    /api/{table}            list (query string = equality filters; repeat a key for IN; with_deleted=1)
//   GET    /api/{table}/{id}       one row
//   POST   /api/{table}            insert (CTI: one call fills the whole chain)
//   PUT    /api/{table}/{id}       update
//   DELETE /api/{table}/{id}       soft delete (or delete where the table has no deleted_at)
//   POST   /api/_tx/begin|commit|rollback, POST /api/_reset
// Tables are addressed in kebab-case: /api/warehouse-bin-inventories → warehouse_bin_inventories.
// Every response uses the backend's ApiResponse shape: { status, message, data }.
import { randomUuid } from '@/utils/crypto';
import { DatabaseError, MockDatabase, type Row } from './database';
import { hasTable } from './schema';
import { seedDatabase } from './seed';

export interface MockRequest { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; url: string; body?: unknown; actorUserId?: number | null }
export interface MockResponse { httpStatus: number; body: { status: 'success' | 'failed'; message: string; data: unknown } }

let db: MockDatabase | null = null;
const database = () => (db ??= new MockDatabase(seedDatabase));

let inTx = false;
const pendingLogs: Row[] = [];

const ok = (message: string, data: unknown, httpStatus = 200): MockResponse => ({ httpStatus, body: { status: 'success', message, data } });
const failed = (httpStatus: number, message: string, data: unknown = null): MockResponse => ({ httpStatus, body: { status: 'failed', message, data } });

const STATUS_OF: Record<string, number> = {
  'Database.NotFound': 404, 'Database.UnknownTable': 404, 'Database.Duplicate': 409, 'Database.DuplicateId': 409,
  'Database.NotNull': 400, 'Database.InvalidEnum': 400,
};

function toTable(segment: string) {
  return segment.replace(/-/g, '_');
}

function parseQuery(search: URLSearchParams) {
  const filter: Row = {};
  let withDeleted = false;
  for (const key of new Set(search.keys())) {
    if (key === 'with_deleted') { withDeleted = search.get(key) === '1'; continue; }
    const all = search.getAll(key);
    filter[key] = all.length > 1 ? all : all[0] === 'null' ? null : all[0];
  }
  return { filter, withDeleted };
}

function writeLog(entry: Row) {
  if (inTx) { pendingLogs.push(entry); return; }
  try { database().insert('system_logs', entry); } catch { /* logging never breaks a request */ }
}

function route(req: MockRequest): MockResponse {
  const url = new URL(req.url, 'http://wisbar.local');
  const parts = url.pathname.replace(/^\/api\/?/, '').split('/').filter(Boolean);
  const d = database();

  if (parts[0] === '_tx' && req.method === 'POST') {
    if (parts[1] === 'begin') { d.begin(); inTx = true; return ok('Transaction.Started', null); }
    if (parts[1] === 'commit') { d.commit(); inTx = false; for (const l of pendingLogs.splice(0)) writeLog(l); return ok('Transaction.Committed', null); }
    if (parts[1] === 'rollback') { d.rollback(); inTx = false; for (const l of pendingLogs.splice(0)) writeLog(l); return ok('Transaction.RolledBack', null); }
  }
  if (parts[0] === '_reset' && req.method === 'POST') { d.reset(); inTx = false; pendingLogs.length = 0; return ok('Database.Reset', null); }

  const table = toTable(parts[0] ?? '');
  if (!table || !hasTable(table)) return failed(404, 'Api.RouteNotFound', { path: url.pathname });
  const id = parts[1] !== undefined ? Number(parts[1]) : null;
  if (parts[1] !== undefined && !Number.isFinite(id)) return failed(400, 'Api.InvalidId', { id: parts[1] });

  switch (req.method) {
    case 'GET': {
      if (id !== null) {
        const row = d.get(table, id);
        return row ? ok('Api.Found', row) : failed(404, 'Database.NotFound', { table, id });
      }
      const { filter, withDeleted } = parseQuery(url.searchParams);
      return ok('Api.Listed', d.select(table, filter, withDeleted));
    }
    case 'POST':
      return ok('Api.Created', d.insert(table, (req.body ?? {}) as Row), 201);
    case 'PUT':
      if (id === null) return failed(400, 'Api.InvalidId', null);
      return ok('Api.Updated', d.update(table, id, (req.body ?? {}) as Row));
    case 'DELETE':
      if (id === null) return failed(400, 'Api.InvalidId', null);
      d.remove(table, id);
      return ok('Api.Deleted', { id });
  }
}

export function handle(req: MockRequest): MockResponse {
  const started = performance.now();
  let res: MockResponse;
  try {
    res = route(req);
  } catch (e) {
    res = e instanceof DatabaseError
      ? failed(STATUS_OF[e.code] ?? 400, e.code, e.data)
      : failed(500, 'Server.UnhandledError', { message: e instanceof Error ? e.message : String(e) });
  }
  if (res.httpStatus >= 400) logFailure(req, res, started);
  return res;
}

function logFailure(req: MockRequest, res: MockResponse, started: number) {
  try {
    const url = new URL(req.url, 'http://wisbar.local');
    writeLog({
      request_id: randomUuid(), actor_user_id: req.actorUserId ?? null, event_name: 'api.request_failed',
      severity: res.httpStatus >= 500 ? 'error' : 'warning', environment: 'development', source: 'mock-api', component: 'MockServer',
      operation: `${req.method} ${url.pathname}`, message: res.body.message, outcome: 'failure', http_method: req.method,
      request_path: url.pathname, http_status_code: res.httpStatus, duration_ms: Math.round(performance.now() - started),
      error_code: res.body.message, context: JSON.stringify(res.body.data ?? null), occurred_at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    });
  } catch { /* logging never breaks a request */ }
}

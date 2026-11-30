// In-browser stand-in for the MySQL database. Rows are stored per table with exactly the database columns
// (snake_case). It applies what MySQL itself enforces: CTI rows sharing one id, NOT NULL and ENUM checks,
// UNIQUE keys (which carry rules such as "one active incoming per delivery note"), generated columns,
// timestamps and soft delete. Business rules are NOT here: they live in the front-end services.
import { randomUuid } from '@/utils/crypto';
import { chainOf, childrenOf, storedColumns, tableSchema, discriminatorDefault, TABLES } from './schema';

export type Row = Record<string, unknown>;

export class DatabaseError extends Error {
  readonly code: string;
  readonly data: unknown;
  constructor(code: string, data?: unknown) {
    super(code);
    this.code = code;
    this.data = data ?? null;
  }
}

interface State {
  /** schema + seed the data was made with; saved data from another version is thrown away */
  fingerprint?: string;
  /** table → id → row (own columns only) */
  tables: Record<string, Record<string, Row>>;
  /** last id per CTI root table */
  autoIncrement: Record<string, number>;
}

const STORAGE_KEY = 'wisbar-prototype-db-v1';

/**
 * Columns that share a name with a different column of a CTI ancestor are exposed under another name in
 * joined rows. Only requests.status (fulfilment) clashes with transaction_headers.status (draft/signed/reversed).
 */
const ALIASES: Record<string, Record<string, string>> = { requests: { status: 'request_status' } };
const exposedName = (table: string, col: string) => ALIASES[table]?.[col] ?? col;
const UTC_OFFSET: Record<string, string> = { wib: '+07:00', wita: '+08:00', wit: '+09:00' };

const nowUtc = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
const today = () => new Date().toISOString().slice(0, 10);

/** FNV-1a hash of the table definitions and the seed, so a changed schema or seed starts from fresh data. */
function fingerprintOf(seed: (db: MockDatabase) => void): string {
  const text = JSON.stringify(TABLES) + String(seed);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

function emptyState(fingerprint: string): State {
  return { fingerprint, tables: Object.fromEntries(Object.keys(TABLES).map(t => [t, {}])), autoIncrement: {} };
}

export class MockDatabase {
  private state: State;
  private snapshot: string | null = null;
  private txDepth = 0;
  private readonly seed: (db: MockDatabase) => void;
  private readonly fingerprint: string;

  constructor(seed: (db: MockDatabase) => void) {
    this.seed = seed;
    this.fingerprint = fingerprintOf(seed);
    const saved = MockDatabase.load(this.fingerprint);
    if (saved) this.state = saved;
    else {
      this.state = emptyState(this.fingerprint);
      this.seed(this);
      this.persist();
    }
  }

  private static load(fingerprint: string): State | null {
    try {
      const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw) as State;
      // data saved by an older schema or seed would break the services: seed again instead
      if (s.fingerprint !== fingerprint || !s.tables) return null;
      return s;
    } catch {
      return null;
    }
  }

  private persist() {
    if (this.txDepth > 0) return;
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch { /* storage full or blocked: keep working in memory */ }
  }

  /** Throw the data away and seed again. */
  reset() {
    this.state = emptyState(this.fingerprint);
    this.seed(this);
    this.snapshot = null;
    this.txDepth = 0;
    this.persist();
  }

  // ------------------------------------------------------------------ transactions

  begin() {
    if (this.txDepth === 0) this.snapshot = JSON.stringify(this.state);
    this.txDepth++;
  }

  commit() {
    if (this.txDepth === 0) return;
    this.txDepth--;
    if (this.txDepth === 0) { this.snapshot = null; this.persist(); }
  }

  rollback() {
    if (this.txDepth === 0) return;
    if (this.snapshot) this.state = JSON.parse(this.snapshot) as State;
    this.snapshot = null;
    this.txDepth = 0;
  }

  // ------------------------------------------------------------------ reads

  /** Rows of a table joined with its CTI ancestors. Soft-deleted rows are left out unless asked for. */
  select(table: string, filter: Row = {}, withDeleted = false): Row[] {
    const own = this.state.tables[table];
    if (!own) throw new DatabaseError('Database.UnknownTable', { table });
    const rows: Row[] = [];
    for (const id of Object.keys(own)) {
      const row = this.joined(table, Number(id));
      if (!row) continue;
      if (!withDeleted && row.deleted_at) continue;
      if (!matches(row, filter)) continue;
      rows.push(row);
    }
    return rows.sort((a, b) => Number(a.id) - Number(b.id));
  }

  get(table: string, id: number, withDeleted = true): Row | null {
    const row = this.joined(table, id);
    if (!row || (!withDeleted && row.deleted_at)) return null;
    return row;
  }

  private joined(table: string, id: number): Row | null {
    const chain = chainOf(table);
    const out: Row = {};
    for (const t of chain) {
      const r = this.state.tables[t]?.[id];
      if (!r) return null;
      for (const [k, v] of Object.entries(r)) out[exposedName(t, k)] = v;
    }
    out.id = id;
    return this.withGenerated(table, out);
  }

  /** Generated columns as MySQL computes them. */
  private withGenerated(table: string, row: Row): Row {
    for (const t of chainOf(table)) {
      const cols = tableSchema(t).columns;
      if ('display' in cols) row.display = `${row.code ?? ''} - ${row.name ?? ''}`;
      if ('is_deleted' in cols) row.is_deleted = row.deleted_at ? 1 : 0;
      if ('utc_offset' in cols) row.utc_offset = UTC_OFFSET[String(row.time_zone)] ?? '+07:00';
      if ('measured_net_weight' in cols) {
        const net = round3(Number(row.actual_gross_weight) - Number(row.actual_packaging_weight));
        row.measured_net_weight = net;
        row.net_weight_variance = round3(net - Number(row.written_net_weight));
      }
      if ('one_per_source_key' in cols) row.one_per_source_key = row.source_header_type === 'incoming' || row.source_header_type === 'handover' ? row.active_key ?? null : null;
      if ('signed_key' in cols) row.signed_key = row.decision === 'signed' ? 1 : null;
    }
    return row;
  }

  // ------------------------------------------------------------------ writes

  /**
   * Insert into a table and every CTI ancestor; returns the joined row. Given an id whose ancestors already
   * exist, only the missing subtype rows are added (e.g. item_reclassifications after its lines are written).
   */
  insert(table: string, values: Row): Row {
    const fullChain = chainOf(table);
    const root = fullChain[0];
    const given = Number(values.id ?? 0);
    const id = given > 0 ? given : (this.state.autoIncrement[root] ?? 0) + 1;
    const existing = fullChain.filter(t => this.state.tables[t][id]);
    if (existing.length && (existing.length === fullChain.length || existing.some((t, i) => fullChain[i] !== t))) {
      throw new DatabaseError('Database.DuplicateId', { table: root, id });
    }
    const chain = fullChain.slice(existing.length);
    this.state.autoIncrement[root] = Math.max(this.state.autoIncrement[root] ?? 0, id);

    // Defaults flow up the chain, deepest table first: the leaf's default subtype (e.g. put_away_details
    // transaction_type = 'put_away_detail', transaction_header_type = 'put_away') also names its ancestors' rows.
    const filled: Row = { ...values };
    for (let i = chain.length - 1; i > 0; i--) {
      for (const [col, c] of Object.entries(tableSchema(chain[i]).columns)) {
        if (c.generated || filled[col] !== undefined || c.default === undefined || c.default === null) continue;
        if (typeof c.default === 'string' && c.default.startsWith('(')) continue;
        const shared = chain.slice(0, i).some(t => col in tableSchema(t).columns);
        if (shared) filled[col] = c.default;
      }
      const d = tableSchema(chain[i]).discriminator;
      if (d && (filled[d] === undefined || filled[d] === null)) filled[d] = discriminatorDefault(chain[i]);
    }

    const now = nowUtc();
    for (const t of chain) {
      const row: Row = {};
      for (const col of storedColumns(t)) {
        const c = tableSchema(t).columns[col];
        let v = filled[exposedName(t, col)];
        if (v === undefined) {
          if (col === 'created_at' || col === 'updated_at') v = now;
          else if (c.default !== undefined) v = defaultValue(c.default);
          else v = null;
        }
        row[col] = v;
      }
      this.state.tables[t][id] = row;
    }
    try {
      for (const t of chain) this.check(t, id);
    } catch (e) {
      for (const t of chain) delete this.state.tables[t][id];
      throw e;
    }
    this.persist();
    return this.joined(table, id)!;
  }

  /** Update the columns of a row, in whichever table of the chain owns each column. */
  update(table: string, id: number, patch: Row): Row {
    const chain = chainOf(table);
    if (!this.state.tables[table][id]) throw new DatabaseError('Database.NotFound', { table, id });
    const before = chain.map(t => ({ t, row: { ...this.state.tables[t][id] } }));
    const now = nowUtc();
    for (const t of chain) {
      const cols = storedColumns(t);
      const row = this.state.tables[t][id];
      let touched = false;
      for (const col of cols) {
        const v = patch[exposedName(t, col)];
        if (v === undefined) continue;
        row[col] = v;
        touched = true;
      }
      if (touched && cols.includes('updated_at')) row.updated_at = now;
    }
    try {
      for (const t of chain) this.check(t, id);
    } catch (e) {
      for (const b of before) this.state.tables[b.t][id] = b.row;
      throw e;
    }
    this.persist();
    return this.joined(table, id)!;
  }

  /** Soft delete where the chain has deleted_at, otherwise remove the rows (and any CTI children). */
  remove(table: string, id: number): void {
    const chain = chainOf(table);
    const root = chain[0];
    if (!this.state.tables[table][id]) throw new DatabaseError('Database.NotFound', { table, id });
    if ('deleted_at' in tableSchema(root).columns) {
      this.update(table, id, { deleted_at: nowUtc() });
      return;
    }
    const drop = (t: string) => { delete this.state.tables[t][id]; for (const c of childrenOf(t)) drop(c); };
    drop(root);
    this.persist();
  }

  /** NOT NULL, ENUM and UNIQUE checks for one row of one table. */
  private check(table: string, id: number) {
    const schema = tableSchema(table);
    const row = this.state.tables[table][id];
    for (const [col, c] of Object.entries(schema.columns)) {
      if (c.generated || col === 'id') continue;
      const v = row[col];
      if ((v === null || v === undefined) && !c.nullable) throw new DatabaseError('Database.NotNull', { table, column: col });
      if (c.values && v !== null && v !== undefined && !c.values.includes(String(v))) throw new DatabaseError('Database.InvalidEnum', { table, column: col, value: v });
    }
    if (!schema.unique.length) return;
    const mine = this.joined(table, id)!;
    for (const key of schema.unique) {
      if (key.columns.includes('id')) continue;
      if (key.activeOnly && mine.deleted_at) continue;
      const values = key.columns.map(c => mine[c]);
      if (values.some(v => v === null || v === undefined)) continue;
      for (const otherId of Object.keys(this.state.tables[table])) {
        if (Number(otherId) === id) continue;
        const other = this.joined(table, Number(otherId));
        if (!other || (key.activeOnly && other.deleted_at)) continue;
        if (key.columns.every((c, i) => String(other[c]).toLowerCase() === String(values[i]).toLowerCase())) {
          throw new DatabaseError('Database.Duplicate', { table, key: key.name, columns: key.columns });
        }
      }
    }
  }
}

function defaultValue(d: string | number | null): unknown {
  if (typeof d !== 'string' || !d.startsWith('(')) return d;
  if (/uuid\(\)/i.test(d)) return randomUuid();
  if (/curdate\(\)/i.test(d)) return today();
  return null;
}

function matches(row: Row, filter: Row): boolean {
  for (const [k, v] of Object.entries(filter)) {
    if (v === undefined) continue;
    const actual = row[k];
    if (Array.isArray(v)) { if (!v.map(String).includes(String(actual))) return false; continue; }
    if (v === null) { if (actual !== null && actual !== undefined) return false; continue; }
    if (String(actual) !== String(v)) return false;
  }
  return true;
}

function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

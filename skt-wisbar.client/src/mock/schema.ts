// Shape of the generated table registry, plus helpers for class table inheritance (CTI).
import { TABLES } from './schema.generated';

export interface ColumnSchema {
  type: string;
  values?: string[];
  nullable: boolean;
  generated?: boolean;
  default?: string | number | null;
}

export interface UniqueKey {
  name: string;
  columns: string[];
  /** The key ignores soft-deleted rows (nullif(is_deleted, 1) in MySQL). */
  activeOnly: boolean;
}

export interface TableSchema {
  comment: string;
  columns: Record<string, ColumnSchema>;
  /** CTI parent: this table shares its id with the parent row. */
  parent: string | null;
  /** Column that names the subtype, shared with the parent. */
  discriminator: string | null;
  unique: UniqueKey[];
}

export function tableSchema(table: string): TableSchema {
  const t = TABLES[table];
  if (!t) throw new Error(`Unknown table ${table}`);
  return t;
}

export function hasTable(table: string): boolean {
  return table in TABLES;
}

/** The table and its CTI ancestors, root first: put_aways → [transaction_headers, stock_movements, put_aways]. */
export function chainOf(table: string): string[] {
  const chain: string[] = [];
  for (let t: string | null = table; t; t = tableSchema(t).parent) chain.unshift(t);
  return chain;
}

/** Direct CTI children of a table. */
export function childrenOf(table: string): string[] {
  return Object.entries(TABLES).filter(([, t]) => t.parent === table).map(([name]) => name);
}

/** Columns a row of this table stores itself (no generated ones, no id). */
export function storedColumns(table: string): string[] {
  return Object.entries(tableSchema(table).columns).filter(([name, c]) => !c.generated && name !== 'id').map(([name]) => name);
}

/** The default subtype value a CTI child table declares for its discriminator column. */
export function discriminatorDefault(table: string): string | null {
  const t = tableSchema(table);
  if (!t.discriminator) return null;
  const d = t.columns[t.discriminator]?.default;
  return typeof d === 'string' ? d : null;
}

export { TABLES };

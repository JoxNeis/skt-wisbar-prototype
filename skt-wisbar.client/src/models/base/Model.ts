// Base classes of every model. A model stores one database row (camelCase properties for the snake_case
// columns); CTI subtypes extend their parent model, exactly as the child table extends the parent table.
import { camelize, snakeize, type Row } from '@/utils/case';

type DataKeys<T> = { [K in keyof T]: T[K] extends (...args: never[]) => unknown ? never : K }[keyof T];
/** The data fields of a model (no methods). */
export type ModelData<T> = Partial<Pick<T, DataKeys<T>>>;

export abstract class Model {
  /**
   * API resource = the database table this model is read from and written to (the CTI leaf).
   * Every concrete model sets it.
   */
  static readonly resource: string = '';

  /** New model with defaults, then the given fields. */
  static create<T extends Model>(this: new () => T, data: ModelData<T> = {}): T {
    return new this().assign(data as Row);
  }

  /** Model from an API row (snake_case columns). Columns the model does not own are ignored. */
  static fromRow<T extends Model>(this: new () => T, row: Row): T {
    return new this().assign(camelize(row));
  }

  /** Copies the given fields that this model declares; computed getters and unknown keys are skipped. */
  assign(data: Row): this {
    const own = new Set(Object.keys(this));
    for (const [k, v] of Object.entries(data)) if (own.has(k) && v !== undefined) (this as Row)[k] = v;
    return this;
  }

  /** The row to send to the API (snake_case). */
  toRow(): Row {
    const data: Row = {};
    for (const k of Object.keys(this)) data[k] = (this as Row)[k];
    // a new row has no id yet: the database gives it one
    if (data.id === 0) delete data.id;
    return snakeize(data);
  }

  /** Error codes; empty when the model is valid. Subclasses add their rules and call super. */
  validate(): string[] {
    return [];
  }

  clone(): this {
    const copy = Object.create(Object.getPrototypeOf(this)) as this;
    return Object.assign(copy, this);
  }
}

/** A row with an id and audit times (UTC). */
export abstract class Entity extends Model {
  id = 0;
  createdAt: string | null = null;
  updatedAt: string | null = null;

  get isNew(): boolean {
    return !this.id;
  }

  /** Database rows are written without the audit columns: the database fills them. */
  override toRow(): Row {
    const row = super.toRow();
    delete row.created_at;
    delete row.updated_at;
    return row;
  }
}

/** Soft delete: deleted_at set = hidden, not removed (is_deleted is generated). */
export abstract class SoftDeletableEntity extends Entity {
  deletedAt: string | null = null;

  get isDeleted(): boolean {
    return this.deletedAt !== null;
  }
}

/** code + name; display = "code - name" (a generated column in the database). */
export abstract class CodedEntity extends SoftDeletableEntity {
  code = '';
  name = '';

  get display(): string {
    return `${this.code} - ${this.name}`;
  }

  /** "code · name", the label used in pickers. */
  get label(): string {
    return `${this.code} · ${this.name}`;
  }
}

/** valid_from / valid_until (NULL = open-ended). */
export interface TimeBound {
  validFrom: string | null;
  validUntil: string | null;
}

/** Whether a time-bound row is valid on a date (YYYY-MM-DD) or instant. */
export function isValidOn(t: TimeBound, date: string): boolean {
  const d = date.slice(0, 10);
  if (t.validFrom && t.validFrom.slice(0, 10) > d) return false;
  if (t.validUntil && t.validUntil.slice(0, 10) < d) return false;
  return true;
}

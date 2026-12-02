// Typed access to the API resources, the front-end twin of the backend DAO layer: every method is one HTTP
// call, and rows are turned into models. Services use it; they never build URLs themselves.
import type { Model } from '@/models/base/Model';
import { camelize, type Row } from '@/utils/case';
import { HttpManager, type Query } from './HttpManager';
import { AppError } from './AppError';

export type ModelClass<T extends Model> = (new () => T) & { readonly resource: string; readonly name: string };

const path = (cls: { resource: string }, id?: number) => `/api/${cls.resource.replace(/_/g, '-')}${id !== undefined ? `/${id}` : ''}`;

export class DataManager {
  static readonly instance = new DataManager();
  private readonly http = HttpManager.instance;

  private toModel<T extends Model>(cls: ModelClass<T>, row: Row): T {
    return new cls().assign(camelize(row));
  }

  /** Rows matching the filter (snake_case column = value; an array means IN). Soft-deleted rows are left out. */
  async list<T extends Model>(cls: ModelClass<T>, filter?: Query, withDeleted = false): Promise<T[]> {
    // "IN ()" matches nothing (an empty list must not turn into "no filter")
    if (filter && Object.values(filter).some(v => Array.isArray(v) && v.length === 0)) return [];
    const res = await this.http.get<Row[]>(path(cls), { ...filter, ...(withDeleted ? { with_deleted: 1 } : {}) });
    return res.data.map(r => this.toModel(cls, r));
  }

  async find<T extends Model>(cls: ModelClass<T>, id: number | null | undefined): Promise<T | null> {
    if (!id) return null;
    try {
      const res = await this.http.get<Row>(path(cls, id));
      return this.toModel(cls, res.data);
    } catch (e) {
      if (e instanceof AppError && e.httpStatus === 404) return null;
      throw e;
    }
  }

  /** One row; throws "<Model>.NotFound" when it does not exist. */
  async get<T extends Model>(cls: ModelClass<T>, id: number): Promise<T> {
    const m = await this.find(cls, id);
    if (!m) throw new AppError(`${cls.name}.NotFound`, { id });
    return m;
  }

  async first<T extends Model>(cls: ModelClass<T>, filter: Query): Promise<T | null> {
    return (await this.list(cls, filter))[0] ?? null;
  }

  async insert<T extends Model>(entity: T): Promise<T> {
    const cls = entity.constructor as ModelClass<T>;
    const res = await this.http.post<Row>(path(cls), entity.toRow());
    return this.toModel(cls, res.data);
  }

  /** Adds the subtype row(s) of an existing CTI parent row (same id). */
  async extend<T extends Model & { id: number }>(entity: T): Promise<T> {
    return this.insert(entity);
  }

  /** Writes the given columns (camelCase keys), or the whole entity. */
  async update<T extends Model & { id: number }>(entity: T, patch?: Partial<Record<keyof T, unknown>>): Promise<T> {
    const cls = entity.constructor as ModelClass<T>;
    const body = patch ? Object.fromEntries(Object.entries(patch).map(([k, v]) => [k.replace(/[A-Z]/g, c => `_${c.toLowerCase()}`), v])) : entity.toRow();
    const res = await this.http.put<Row>(path(cls, entity.id), body);
    return this.toModel(cls, res.data);
  }

  async remove<T extends Model>(cls: ModelClass<T>, id: number): Promise<void> {
    await this.http.delete(path(cls, id));
  }

  /** Runs the writes in one database transaction: all or nothing. */
  async transaction<R>(work: () => Promise<R>): Promise<R> {
    await this.http.post('/api/_tx/begin');
    try {
      const r = await work();
      await this.http.post('/api/_tx/commit');
      return r;
    } catch (e) {
      await this.http.post('/api/_tx/rollback');
      throw e;
    }
  }

  async resetDatabase(): Promise<void> {
    await this.http.post('/api/_reset');
  }
}

// Maintenance of master data tables: list, save (validated by the model) and delete (soft delete).
import { BaseService } from '@/services/base/BaseService';
import { permissionService } from '@/services/authentication/PermissionService';
import { AppError } from '@/managers/AppError';
import { ValidationManager } from '@/managers/ValidationManager';
import type { ModelClass } from '@/managers/DataManager';
import type { Model } from '@/models/base/Model';
import type { PermissionCode } from '@/models/PermissionCode';

export class MasterDataService extends BaseService {
  async list<T extends Model>(cls: ModelClass<T>): Promise<T[]> {
    return this.data.list(cls);
  }

  /** Inserts or updates one row after the model's own validation. */
  async save<T extends Model & { id: number }>(cls: ModelClass<T>, id: number | null, fields: Record<string, unknown>, permission: PermissionCode): Promise<T> {
    await this.requirePermission(permission);
    const entity = id ? await this.data.get(cls, id) : new cls();
    entity.assign(fields);
    ValidationManager.assertValid(entity);
    const saved = id ? await this.data.update(entity) : await this.data.insert(entity);
    if (permission === 'account.manage') permissionService.clear();
    await this.log(id ? 'master.update' : 'master.create', cls.resource, saved.id, `${id ? 'Mengubah' : 'Menambah'} ${cls.resource} #${saved.id}`);
    return saved;
  }

  async remove<T extends Model>(cls: ModelClass<T>, id: number, permission: PermissionCode) {
    await this.requirePermission(permission);
    if (!id) throw new AppError('Database.NotFound');
    await this.data.remove(cls, id);
    await this.log('master.delete', cls.resource, id, `Menghapus ${cls.resource} #${id}`);
  }
}

export const masterDataService = new MasterDataService();

// Master data maintenance: one entry per table (model class + the permission that maintains it).
// The views describe the columns and fields of each table; this controller parses the values and saves.
import { masterDataService } from '@/services/master/MasterDataService';
import { CryptoManager } from '@/managers/CryptoManager';
import { ValidationManager as V } from '@/managers/ValidationManager';
import { AppError } from '@/managers/AppError';
import type { ModelClass } from '@/managers/DataManager';
import type { Model } from '@/models/base/Model';
import type { PermissionCode } from '@/models/PermissionCode';
import { Vendor } from '@/models/entities/organization/Vendor';
import { Location } from '@/models/entities/organization/Location';
import { LocationArea } from '@/models/entities/organization/LocationArea';
import { Warehouse } from '@/models/entities/facility/Warehouse';
import { ProductionWarehouse } from '@/models/entities/facility/ProductionWarehouse';
import { Production } from '@/models/entities/facility/Production';
import { WarehouseBin } from '@/models/entities/facility/WarehouseBin';
import { ProductionGroup } from '@/models/entities/facility/ProductionGroup';
import { ProductionGroupMember } from '@/models/entities/facility/ProductionGroupMember';
import { ProductionGroupBrand } from '@/models/entities/facility/ProductionGroupBrand';
import { ProductionReturnBin } from '@/models/entities/facility/ProductionReturnBin';
import { Brand } from '@/models/entities/item/Brand';
import { LocationBrand } from '@/models/entities/item/LocationBrand';
import { ItemType } from '@/models/entities/item/ItemType';
import { Item } from '@/models/entities/item/Item';
import { ItemUnitConversion } from '@/models/entities/item/ItemUnitConversion';
import { UnitOfMeasurement } from '@/models/entities/item/UnitOfMeasurement';
import { User } from '@/models/entities/account/User';
import { Employee } from '@/models/entities/account/Employee';
import { Jobdesk } from '@/models/entities/account/Jobdesk';
import { EmployeeJobdesk } from '@/models/entities/account/EmployeeJobdesk';
import { EmployeePermission } from '@/models/entities/account/EmployeePermission';
import { JobdeskOrderableItem } from '@/models/entities/account/JobdeskOrderableItem';
import { DocumentSequence } from '@/models/entities/document/DocumentSequence';

export interface MasterResource {
  model: ModelClass<Model & { id: number }>;
  permission: PermissionCode;
  /** fields typed as numbers, dates or ids, so text from the form is parsed into them */
  numbers?: string[];
  ids?: string[];
  dates?: string[];
}

const ADMIN: PermissionCode = 'master_data.manage';
const ACCOUNT: PermissionCode = 'account.manage';
const GROUP: PermissionCode = 'production_group.manage';

export const MASTER_RESOURCES = {
  vendors: { model: Vendor, permission: ADMIN },
  locations: { model: Location, permission: ADMIN },
  'location-areas': { model: LocationArea, permission: ADMIN, ids: ['locationId'] },
  'location-brands': { model: LocationBrand, permission: ADMIN, ids: ['locationId', 'brandId', 'administeredBy'], dates: ['validFrom', 'validUntil'] },
  warehouses: { model: Warehouse, permission: ADMIN, ids: ['locationAreaId', 'locationId'] },
  'production-warehouses': { model: ProductionWarehouse, permission: ADMIN, ids: ['locationAreaId', 'locationId', 'productionId'] },
  productions: { model: Production, permission: ADMIN, ids: ['locationAreaId', 'locationId'] },
  bins: { model: WarehouseBin, permission: ADMIN, ids: ['warehouseId'], numbers: ['sortSequence', 'maximumPalletAmount', 'isActive'] },
  'production-groups': { model: ProductionGroup, permission: GROUP, ids: ['productionId'] },
  'production-group-members': { model: ProductionGroupMember, permission: GROUP, ids: ['productionGroupId', 'employeeId'], dates: ['validFrom', 'validUntil'] },
  'production-group-brands': { model: ProductionGroupBrand, permission: GROUP, ids: ['productionGroupId', 'brandId', 'administeredBy'], dates: ['validFrom', 'validUntil'] },
  'production-return-bins': { model: ProductionReturnBin, permission: GROUP, ids: ['productionId', 'warehouseId', 'warehouseBinId', 'assignedBy'], dates: ['validFrom', 'validUntil'] },
  brands: { model: Brand, permission: ADMIN, dates: ['validFrom', 'validUntil'] },
  'item-types': { model: ItemType, permission: ADMIN, ids: ['defaultUnitOfMeasurementId'], numbers: ['defaultDaysToExpiry', 'needPallet', 'needWeighing'] },
  items: { model: Item, permission: ADMIN, ids: ['brandId', 'itemTypeId', 'unitOfMeasurementId'], numbers: ['daysToExpiry'], dates: ['validFrom', 'validUntil'] },
  'unit-conversions': { model: ItemUnitConversion, permission: ADMIN, ids: ['itemId', 'unitOfMeasurementId'], numbers: ['factorToBase'] },
  units: { model: UnitOfMeasurement, permission: ADMIN },
  users: { model: User, permission: ACCOUNT, numbers: ['mustChangePassword'] },
  employees: { model: Employee, permission: ACCOUNT, ids: ['supervisorId'], numbers: ['mustChangePassword'] },
  jobdesks: { model: Jobdesk, permission: ACCOUNT },
  assignments: { model: EmployeeJobdesk, permission: ACCOUNT, ids: ['employeeId', 'jobdeskId', 'locationId'], dates: ['validFrom', 'validUntil'] },
  'employee-permissions': { model: EmployeePermission, permission: ACCOUNT, ids: ['employeeId', 'permissionId', 'locationId'], dates: ['validFrom', 'validUntil'] },
  'orderable-items': { model: JobdeskOrderableItem, permission: ACCOUNT, ids: ['jobdeskId', 'itemId'], dates: ['validFrom', 'validUntil'] },
  numbering: { model: DocumentSequence, permission: ADMIN, numbers: ['currentValue', 'paddingLength'] },
} satisfies Record<string, MasterResource>;

export type MasterKey = keyof typeof MASTER_RESOURCES;

const resource = (key: string): MasterResource => {
  const r = (MASTER_RESOURCES as Record<string, MasterResource>)[key];
  if (!r) throw new AppError('Api.RouteNotFound');
  return r;
};

export class MasterDataController {
  list(key: string) {
    return masterDataService.list(resource(key).model);
  }

  async save(key: string, id: unknown, values: Record<string, unknown>, password?: string) {
    const r = resource(key);
    const fields: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(values)) {
      if (r.ids?.includes(k)) fields[k] = V.parseOptionalId(v, k);
      else if (r.numbers?.includes(k)) fields[k] = V.parseOptionalNumber(v, k);
      else if (r.dates?.includes(k)) fields[k] = V.parseOptionalDate(v, k);
      else fields[k] = typeof v === 'string' ? V.parseText(v) ?? (k === 'code' || k === 'name' ? '' : null) : v;
    }
    // a new account gets an initial password that must be changed after the first login
    if ((key === 'users' || key === 'employees') && password) {
      fields.passwordHash = await CryptoManager.hashPassword(password, String(fields.username ?? ''));
      fields.mustChangePassword = 1;
    }
    return masterDataService.save(r.model, V.parseOptionalId(id, 'id'), fields, r.permission);
  }

  remove(key: string, id: unknown) {
    const r = resource(key);
    return masterDataService.remove(r.model, V.parseId(id, 'id'), r.permission);
  }
}

export const masterDataController = new MasterDataController();

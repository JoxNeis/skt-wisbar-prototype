// Loads the master data a screen needs in one go (parallel requests).
import { BaseService } from '@/services/base/BaseService';
import { Catalog } from './Catalog';
import { UnitOfMeasurement } from '@/models/entities/item/UnitOfMeasurement';
import { ItemType } from '@/models/entities/item/ItemType';
import { Brand } from '@/models/entities/item/Brand';
import { Item } from '@/models/entities/item/Item';
import { Batch } from '@/models/entities/item/Batch';
import { ItemUnitConversion } from '@/models/entities/item/ItemUnitConversion';
import { LocationBrand } from '@/models/entities/item/LocationBrand';
import { Vendor } from '@/models/entities/organization/Vendor';
import { Location } from '@/models/entities/organization/Location';
import { LocationArea } from '@/models/entities/organization/LocationArea';
import { Warehouse } from '@/models/entities/facility/Warehouse';
import { ProductionWarehouse } from '@/models/entities/facility/ProductionWarehouse';
import { Production } from '@/models/entities/facility/Production';
import { WarehouseBin } from '@/models/entities/facility/WarehouseBin';
import { WarehouseBinDesignation } from '@/models/entities/facility/WarehouseBinDesignation';
import { ProductionGroup } from '@/models/entities/facility/ProductionGroup';
import { ProductionGroupMember } from '@/models/entities/facility/ProductionGroupMember';
import { ProductionReturnBin } from '@/models/entities/facility/ProductionReturnBin';
import { User } from '@/models/entities/account/User';
import { Employee } from '@/models/entities/account/Employee';
import { Jobdesk } from '@/models/entities/account/Jobdesk';
import { EmployeeJobdesk } from '@/models/entities/account/EmployeeJobdesk';

export class CatalogService extends BaseService {
  async load(): Promise<Catalog> {
    const d = this.data;
    const [units, itemTypes, brands, items, batches, conversions, locationBrands, vendors, locations, areas, warehouses, productionWarehouses,
      productions, bins, designations, groups, members, returnBins, users, employees, jobdesks, employeeJobdesks] = await Promise.all([
      d.list(UnitOfMeasurement), d.list(ItemType), d.list(Brand), d.list(Item), d.list(Batch), d.list(ItemUnitConversion), d.list(LocationBrand),
      d.list(Vendor), d.list(Location), d.list(LocationArea), d.list(Warehouse), d.list(ProductionWarehouse), d.list(Production),
      d.list(WarehouseBin), d.list(WarehouseBinDesignation), d.list(ProductionGroup), d.list(ProductionGroupMember), d.list(ProductionReturnBin),
      d.list(User, undefined, true), d.list(Employee, undefined, true), d.list(Jobdesk), d.list(EmployeeJobdesk),
    ]);
    return Catalog.build({
      units, itemTypes, brands, items, batches, conversions, locationBrands, organizations: [...vendors, ...locations], locations, areas,
      warehouses, productionWarehouses, productions, bins, designations, groups, members, returnBins, users, employees, jobdesks, employeeJobdesks,
    });
  }
}

export const catalogService = new CatalogService();

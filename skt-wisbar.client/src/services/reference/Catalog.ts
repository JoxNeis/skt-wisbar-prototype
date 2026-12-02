// Master data loaded once for a screen: lookups, labels, unit conversion and the site layout.
import type { UnitOfMeasurement } from '@/models/entities/item/UnitOfMeasurement';
import type { ItemType } from '@/models/entities/item/ItemType';
import type { Brand } from '@/models/entities/item/Brand';
import type { Item } from '@/models/entities/item/Item';
import type { Batch } from '@/models/entities/item/Batch';
import type { ItemUnitConversion } from '@/models/entities/item/ItemUnitConversion';
import type { LocationBrand } from '@/models/entities/item/LocationBrand';
import type { Organization } from '@/models/entities/organization/Organization';
import type { Location } from '@/models/entities/organization/Location';
import type { LocationArea } from '@/models/entities/organization/LocationArea';
import type { Warehouse } from '@/models/entities/facility/Warehouse';
import { ProductionWarehouse } from '@/models/entities/facility/ProductionWarehouse';
import type { Production } from '@/models/entities/facility/Production';
import type { WarehouseBin } from '@/models/entities/facility/WarehouseBin';
import type { WarehouseBinDesignation } from '@/models/entities/facility/WarehouseBinDesignation';
import type { ProductionGroup } from '@/models/entities/facility/ProductionGroup';
import type { ProductionGroupMember } from '@/models/entities/facility/ProductionGroupMember';
import type { ProductionReturnBin } from '@/models/entities/facility/ProductionReturnBin';
import type { Employee } from '@/models/entities/account/Employee';
import type { User } from '@/models/entities/account/User';
import type { Jobdesk } from '@/models/entities/account/Jobdesk';
import type { EmployeeJobdesk } from '@/models/entities/account/EmployeeJobdesk';
import type { StorageType } from '@/models/enums';
import { AppError } from '@/managers/AppError';
import { round3 } from '@/utils/format';

export interface Person {
  id: number;
  name: string;
  username: string;
  employee: Employee | null;
}

export class Catalog {
  readonly units = new Map<number, UnitOfMeasurement>();
  readonly itemTypes = new Map<number, ItemType>();
  readonly brands = new Map<number, Brand>();
  readonly items = new Map<number, Item>();
  readonly batches = new Map<number, Batch>();
  readonly conversions = new Map<number, ItemUnitConversion[]>();
  readonly locationBrands: LocationBrand[] = [];
  readonly organizations = new Map<number, Organization>();
  readonly locations: Location[] = [];
  readonly areas = new Map<number, LocationArea>();
  readonly warehouses = new Map<number, Warehouse>();
  readonly productions = new Map<number, Production>();
  readonly bins = new Map<number, WarehouseBin>();
  readonly designations: WarehouseBinDesignation[] = [];
  readonly groups = new Map<number, ProductionGroup>();
  readonly members: ProductionGroupMember[] = [];
  readonly returnBins: ProductionReturnBin[] = [];
  readonly people = new Map<number, Person>();
  readonly jobdesks = new Map<number, Jobdesk>();
  readonly employeeJobdesks: EmployeeJobdesk[] = [];

  static build(parts: {
    units: UnitOfMeasurement[]; itemTypes: ItemType[]; brands: Brand[]; items: Item[]; batches: Batch[]; conversions: ItemUnitConversion[];
    locationBrands: LocationBrand[]; organizations: Organization[]; locations: Location[]; areas: LocationArea[]; warehouses: Warehouse[];
    productionWarehouses: ProductionWarehouse[]; productions: Production[]; bins: WarehouseBin[]; designations: WarehouseBinDesignation[];
    groups: ProductionGroup[]; members: ProductionGroupMember[]; returnBins: ProductionReturnBin[]; users: User[]; employees: Employee[];
    jobdesks: Jobdesk[]; employeeJobdesks: EmployeeJobdesk[];
  }): Catalog {
    const c = new Catalog();
    for (const u of parts.units) c.units.set(u.id, u);
    for (const t of parts.itemTypes) c.itemTypes.set(t.id, t);
    for (const b of parts.brands) c.brands.set(b.id, b);
    for (const i of parts.items) c.items.set(i.id, i);
    for (const b of parts.batches) c.batches.set(b.id, b);
    for (const x of parts.conversions) c.conversions.set(x.itemId, [...(c.conversions.get(x.itemId) ?? []), x]);
    c.locationBrands.push(...parts.locationBrands);
    for (const o of parts.organizations) c.organizations.set(o.id, o);
    c.locations.push(...parts.locations);
    for (const a of parts.areas) c.areas.set(a.id, a);
    for (const w of parts.warehouses) c.warehouses.set(w.id, w);
    for (const w of parts.productionWarehouses) c.warehouses.set(w.id, w);
    for (const p of parts.productions) c.productions.set(p.id, p);
    for (const b of parts.bins) c.bins.set(b.id, b);
    c.designations.push(...parts.designations);
    for (const g of parts.groups) c.groups.set(g.id, g);
    c.members.push(...parts.members);
    c.returnBins.push(...parts.returnBins);
    for (const j of parts.jobdesks) c.jobdesks.set(j.id, j);
    c.employeeJobdesks.push(...parts.employeeJobdesks);
    const employees = new Map(parts.employees.map(e => [e.id, e]));
    for (const u of parts.users) {
      const e = employees.get(u.id) ?? null;
      c.people.set(u.id, { id: u.id, username: u.username, name: e ? e.fullName : u.username, employee: e });
    }
    return c;
  }

  // ---------------------------------------------------------------- labels

  unitCode(id: number | null | undefined): string {
    return (id && this.units.get(id)?.code) || '';
  }

  item(id: number | null | undefined): Item | undefined {
    return id ? this.items.get(id) : undefined;
  }

  batch(id: number | null | undefined): Batch | undefined {
    return id ? this.batches.get(id) : undefined;
  }

  itemOfBatch(batchId: number | null | undefined): Item | undefined {
    return this.item(this.batch(batchId)?.itemId);
  }

  itemTypeOf(itemId: number): ItemType | undefined {
    return this.itemTypes.get(this.items.get(itemId)?.itemTypeId ?? 0);
  }

  baseUnitCode(itemId: number | null | undefined): string {
    return this.unitCode(this.item(itemId)?.unitOfMeasurementId);
  }

  orgName(id: number | null | undefined): string {
    return (id && this.organizations.get(id)?.name) || '—';
  }

  personName(id: number | null | undefined): string {
    return (id && this.people.get(id)?.name) || '—';
  }

  warehouse(id: number | null | undefined): Warehouse | undefined {
    return id ? this.warehouses.get(id) : undefined;
  }

  warehouseLabel(id: number | null | undefined): string {
    const w = this.warehouse(id);
    return w ? `${w.code} · ${w.name}` : '—';
  }

  bin(id: number | null | undefined): WarehouseBin | undefined {
    return id ? this.bins.get(id) : undefined;
  }

  warehouseOfBin(binId: number): Warehouse | undefined {
    return this.warehouse(this.bin(binId)?.warehouseId);
  }

  binsOf(warehouseId: number): WarehouseBin[] {
    return [...this.bins.values()].filter(b => b.warehouseId === warehouseId);
  }

  /** Warehouses at a location (main, production, quarantine). */
  warehousesAt(locationId: number): Warehouse[] {
    return [...this.warehouses.values()].filter(w => w.locationId === locationId);
  }

  /** The staging or return warehouse of a production. */
  productionWarehouse(productionId: number, storageType: StorageType): ProductionWarehouse | undefined {
    return [...this.warehouses.values()].find((w): w is ProductionWarehouse => w instanceof ProductionWarehouse && w.productionId === productionId && w.storageType === storageType);
  }

  employeesWithJobdesk(code: string, locationId: number, date: string): Person[] {
    const jobdesk = [...this.jobdesks.values()].find(j => j.code === code);
    if (!jobdesk) return [];
    const ids = new Set(this.employeeJobdesks.filter(a => a.jobdeskId === jobdesk.id && a.locationId === locationId && a.isValidOn(date)).map(a => a.employeeId));
    return [...this.people.values()].filter(p => ids.has(p.id));
  }

  jobdeskNamesOf(userId: number, locationId: number, date: string): string[] {
    return this.employeeJobdesks.filter(a => a.employeeId === userId && a.locationId === locationId && a.isValidOn(date)).map(a => this.jobdesks.get(a.jobdeskId)?.name ?? '').filter(Boolean);
  }

  // ---------------------------------------------------------------- units

  /** How many base units are in one of this unit; null when the item has no conversion for it. */
  factor(itemId: number, unitId: number): number | null {
    const item = this.items.get(itemId);
    if (!item) return null;
    if (item.unitOfMeasurementId === unitId) return 1;
    return this.conversions.get(itemId)?.find(c => c.unitOfMeasurementId === unitId)?.factorToBase ?? null;
  }

  /** amount × factor_to_base (the base_amount trigger); throws Unit.NoConversion. */
  toBase(itemId: number, unitId: number, amount: number): number {
    const f = this.factor(itemId, unitId);
    if (f === null) throw new AppError('Unit.NoConversion', { itemId, unitId });
    return round3(amount * f);
  }

  /** Units an item can be counted in: its base unit first, then every conversion. */
  unitsOfItem(itemId: number): UnitOfMeasurement[] {
    const item = this.items.get(itemId);
    if (!item) return [];
    const ids = [item.unitOfMeasurementId, ...(this.conversions.get(itemId) ?? []).map(c => c.unitOfMeasurementId)];
    return ids.map(i => this.units.get(i)).filter((u): u is UnitOfMeasurement => !!u);
  }

  // ---------------------------------------------------------------- rules on master data

  isBrandHandled(locationId: number, brandId: number, date: string): boolean {
    return this.locationBrands.some(lb => lb.locationId === locationId && lb.brandId === brandId && lb.isValidOn(date));
  }

  isMember(groupId: number, employeeId: number, date: string): boolean {
    return this.members.some(m => m.productionGroupId === groupId && m.employeeId === employeeId && m.isValidOn(date));
  }

  /** Designation of a bin for an item on a date. */
  designation(binId: number, itemId: number, date: string): WarehouseBinDesignation | undefined {
    return this.designations.find(d => d.warehouseBinId === binId && d.itemId === itemId && d.isValidOn(date));
  }

  designationsOfBin(binId: number, date: string): WarehouseBinDesignation[] {
    return this.designations.filter(d => d.warehouseBinId === binId && d.isValidOn(date));
  }
}

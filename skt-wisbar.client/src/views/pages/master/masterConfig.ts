// How each master data table is shown and edited. Field keys are the model properties (camelCase of the columns).
import type { Option } from 'enterract';
import type { Catalog } from '@/controllers/reference/CatalogController';
import type { MasterKey } from '@/controllers/master/MasterDataController';
import { HEADER_LABEL } from '@/models/documentTypes';
import { HEADER_TYPES } from '@/models/enums';

export interface Lookups { c: Catalog; permissions: Array<{ id: number; code: string; name: string }> }

export type FieldKind = 'text' | 'code' | 'textarea' | 'number' | 'int' | 'date' | 'enum' | 'ref' | 'bool' | 'password';

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  help?: string;
  /** enum values with their labels */
  values?: Array<[string, string]>;
  /** options of a ref field */
  ref?: (l: Lookups) => Option<number>[];
  /** only when adding a row */
  onlyNew?: boolean;
  readOnly?: boolean;
}

export interface MasterView {
  title: string;
  section: 'Data master' | 'Akun dan akses';
  subtitle: string;
  /** fields shown as columns in the list (the first is the row title) */
  columns: string[];
  fields: FieldDef[];
}

const named = <T extends { id: number; code: string; name: string; isDeleted?: boolean }>(rows: Iterable<T>) =>
  [...rows].filter(r => !r.isDeleted).map(r => ({ key: r.id, label: `${r.code} · ${r.name}` }));

const R = {
  locations: (l: Lookups) => named(l.c.locations),
  organizations: (l: Lookups) => named(l.c.organizations.values()),
  areas: (l: Lookups) => named(l.c.areas.values()),
  warehouses: (l: Lookups) => named(l.c.warehouses.values()),
  productions: (l: Lookups) => named(l.c.productions.values()),
  groups: (l: Lookups) => named(l.c.groups.values()),
  brands: (l: Lookups) => named(l.c.brands.values()),
  itemTypes: (l: Lookups) => named(l.c.itemTypes.values()),
  items: (l: Lookups) => named(l.c.items.values()),
  units: (l: Lookups) => named(l.c.units.values()),
  jobdesks: (l: Lookups) => named(l.c.jobdesks.values()),
  bins: (l: Lookups) => [...l.c.bins.values()].filter(b => !b.isDeleted).map(b => ({ key: b.id, label: `${b.code} · ${l.c.warehouse(b.warehouseId)?.code ?? ''}` })),
  people: (l: Lookups) => [...l.c.people.values()].map(p => ({ key: p.id, label: `${p.name} (${p.username})` })),
  employees: (l: Lookups) => [...l.c.people.values()].filter(p => p.employee).map(p => ({ key: p.id, label: `${p.name} (${p.username})` })),
  permissions: (l: Lookups) => l.permissions.map(p => ({ key: p.id, label: p.name, description: p.code })),
};

const code: FieldDef = { key: 'code', label: 'Kode', kind: 'code', required: true };
const name: FieldDef = { key: 'name', label: 'Nama', kind: 'text', required: true };
const validity: FieldDef[] = [{ key: 'validFrom', label: 'Berlaku mulai', kind: 'date' }, { key: 'validUntil', label: 'Berlaku sampai', kind: 'date', help: 'Kosong = seterusnya' }];
const facility: FieldDef[] = [code, name, { key: 'locationId', label: 'Lokasi', kind: 'ref', ref: R.locations, required: true }, { key: 'locationAreaId', label: 'Area lokasi', kind: 'ref', ref: R.areas, required: true }];
const STORAGE: Array<[string, string]> = [['staging', 'Staging'], ['return', 'Retur']];
const account: FieldDef[] = [
  { key: 'username', label: 'Username', kind: 'code', required: true },
  { key: 'email', label: 'Email', kind: 'text' },
  { key: 'role', label: 'Peran sistem', kind: 'enum', values: [['normal', 'Normal'], ['site_admin', 'Site admin'], ['admin', 'Admin'], ['super_admin', 'Super admin']], required: true },
  { key: 'status', label: 'Status', kind: 'enum', values: [['active', 'Aktif'], ['inactive', 'Nonaktif'], ['suspended', 'Ditangguhkan']], required: true },
  { key: 'password', label: 'Password awal', kind: 'password', onlyNew: true, help: 'Wajib diganti saat login pertama' },
];

export const MASTER_VIEW: Record<MasterKey, MasterView> = {
  vendors: { title: 'Vendor', section: 'Data master', subtitle: 'Supplier, kontraktor dan ekspedisi.', columns: ['code', 'name', 'type', 'address'],
    fields: [code, name, { key: 'type', label: 'Jenis', kind: 'enum', required: true, values: [['supplier', 'Supplier'], ['contractor', 'Kontraktor'], ['logistics', 'Ekspedisi']] }, { key: 'address', label: 'Alamat', kind: 'textarea' }] },
  locations: { title: 'Lokasi', section: 'Data master', subtitle: 'Pabrik sendiri (inhouse) dan TPO. Zona waktu menentukan tanggal bisnis.', columns: ['code', 'name', 'type', 'timeZone', 'address'],
    fields: [code, name, { key: 'type', label: 'Jenis', kind: 'enum', required: true, values: [['inhouse', 'Inhouse'], ['tpo', 'TPO']] },
      { key: 'timeZone', label: 'Zona waktu', kind: 'enum', required: true, values: [['wib', 'WIB'], ['wita', 'WITA'], ['wit', 'WIT']] }, { key: 'address', label: 'Alamat', kind: 'textarea' }] },
  'location-areas': { title: 'Area lokasi', section: 'Data master', subtitle: 'Area di dalam lokasi tempat gudang dan produksi berada.', columns: ['code', 'name', 'locationId'],
    fields: [code, name, { key: 'locationId', label: 'Lokasi', kind: 'ref', ref: R.locations, required: true }] },
  'location-brands': { title: 'Brand per lokasi', section: 'Data master', subtitle: 'Brand yang ditangani lokasi; incoming dengan brand lain otomatis ditolak.', columns: ['locationId', 'brandId', 'validFrom', 'validUntil'],
    fields: [{ key: 'locationId', label: 'Lokasi', kind: 'ref', ref: R.locations, required: true }, { key: 'brandId', label: 'Brand', kind: 'ref', ref: R.brands, required: true }, { key: 'administeredBy', label: 'Dikelola oleh', kind: 'ref', ref: R.people, required: true }, ...validity] },
  warehouses: { title: 'Gudang', section: 'Data master', subtitle: 'Gudang utama, produksi dan karantina.', columns: ['code', 'name', 'warehouseType', 'locationId'],
    fields: [...facility, { key: 'warehouseType', label: 'Jenis gudang', kind: 'enum', required: true, values: [['main', 'Utama'], ['production', 'Produksi'], ['quarantine', 'Karantina']] }] },
  'production-warehouses': { title: 'Gudang produksi', section: 'Data master', subtitle: 'Gudang staging dan retur milik satu produksi.', columns: ['code', 'name', 'productionId', 'storageType'],
    fields: [...facility, { key: 'productionId', label: 'Produksi', kind: 'ref', ref: R.productions, required: true }, { key: 'storageType', label: 'Fungsi', kind: 'enum', values: STORAGE, required: true }] },
  productions: { title: 'Produksi', section: 'Data master', subtitle: 'Lini produksi di lokasi.', columns: ['code', 'name', 'locationId'], fields: facility },
  bins: { title: 'Bin', section: 'Data master', subtitle: 'Lokasi pallet di gudang. Urutan isi menentukan bin yang diusulkan lebih dulu saat plotting.', columns: ['code', 'warehouseId', 'type', 'hall', 'column', 'position', 'sortSequence', 'maximumPalletAmount', 'isActive'],
    fields: [{ key: 'warehouseId', label: 'Gudang', kind: 'ref', ref: R.warehouses, required: true }, code, name,
      { key: 'type', label: 'Jenis bin', kind: 'enum', required: true, values: [['storage', 'Storage'], ['buffer', 'Buffer'], ['staging', 'Staging'], ['quarantine', 'Karantina']] },
      { key: 'hall', label: 'Hall', kind: 'text' }, { key: 'column', label: 'Kolom', kind: 'text' }, { key: 'position', label: 'Posisi', kind: 'text' },
      { key: 'sortSequence', label: 'Urutan isi', kind: 'int', required: true }, { key: 'maximumPalletAmount', label: 'Maks pallet', kind: 'int', required: true }, { key: 'isActive', label: 'Aktif', kind: 'bool' }] },
  'production-groups': { title: 'Grup produksi', section: 'Data master', subtitle: 'Grup yang mengambil material di staging.', columns: ['code', 'name', 'productionId'],
    fields: [code, name, { key: 'productionId', label: 'Produksi', kind: 'ref', ref: R.productions, required: true }] },
  'production-group-members': { title: 'Anggota grup', section: 'Data master', subtitle: 'Karyawan anggota grup produksi, per rentang tanggal.', columns: ['productionGroupId', 'employeeId', 'validFrom', 'validUntil'],
    fields: [{ key: 'productionGroupId', label: 'Grup', kind: 'ref', ref: R.groups, required: true }, { key: 'employeeId', label: 'Karyawan', kind: 'ref', ref: R.employees, required: true }, ...validity] },
  'production-group-brands': { title: 'Brand grup', section: 'Data master', subtitle: 'Brand yang dikerjakan grup produksi.', columns: ['productionGroupId', 'brandId', 'validFrom', 'validUntil'],
    fields: [{ key: 'productionGroupId', label: 'Grup', kind: 'ref', ref: R.groups, required: true }, { key: 'brandId', label: 'Brand', kind: 'ref', ref: R.brands, required: true }, { key: 'administeredBy', label: 'Dikelola oleh', kind: 'ref', ref: R.people, required: true }, ...validity] },
  'production-return-bins': { title: 'Bin retur produksi', section: 'Data master', subtitle: 'Bin tujuan retur dari lembar harian dan production return.', columns: ['productionId', 'warehouseBinId', 'storageType', 'validFrom', 'validUntil'],
    fields: [{ key: 'productionId', label: 'Produksi', kind: 'ref', ref: R.productions, required: true }, { key: 'warehouseId', label: 'Gudang', kind: 'ref', ref: R.warehouses, required: true },
      { key: 'warehouseBinId', label: 'Bin', kind: 'ref', ref: R.bins, required: true }, { key: 'storageType', label: 'Fungsi', kind: 'enum', values: STORAGE, required: true },
      { key: 'assignedBy', label: 'Ditetapkan oleh', kind: 'ref', ref: R.people, required: true }, ...validity] },
  brands: { title: 'Brand', section: 'Data master', subtitle: 'Brand produk.', columns: ['code', 'name', 'validFrom', 'validUntil'], fields: [code, name, ...validity] },
  'item-types': { title: 'Item type', section: 'Data master', subtitle: 'Jenis item dengan satuan dan umur simpan bawaan, dan apakah perlu pallet atau timbang saat incoming.', columns: ['code', 'name', 'defaultUnitOfMeasurementId', 'defaultDaysToExpiry', 'needPallet', 'needWeighing'],
    fields: [code, name, { key: 'defaultUnitOfMeasurementId', label: 'Satuan bawaan', kind: 'ref', ref: R.units, required: true }, { key: 'defaultDaysToExpiry', label: 'Umur simpan bawaan (hari)', kind: 'int' },
      { key: 'needPallet', label: 'Perlu pallet', kind: 'bool' }, { key: 'needWeighing', label: 'Perlu timbang saat incoming', kind: 'bool' }] },
  items: { title: 'Item', section: 'Data master', subtitle: 'Barang yang disimpan. Umur simpan kosong = ikut item type.', columns: ['code', 'name', 'itemTypeId', 'brandId', 'unitOfMeasurementId', 'daysToExpiry'],
    fields: [code, name, { key: 'faCode', label: 'Kode FA', kind: 'code' }, { key: 'itemTypeId', label: 'Item type', kind: 'ref', ref: R.itemTypes, required: true }, { key: 'brandId', label: 'Brand', kind: 'ref', ref: R.brands, required: true },
      { key: 'unitOfMeasurementId', label: 'Satuan dasar', kind: 'ref', ref: R.units, required: true }, { key: 'daysToExpiry', label: 'Umur simpan (hari)', kind: 'int' }, ...validity] },
  'unit-conversions': { title: 'Konversi satuan', section: 'Data master', subtitle: 'Satuan lain per item dan faktornya ke satuan dasar (mis. 1 box = 25 kg).', columns: ['itemId', 'unitOfMeasurementId', 'factorToBase'],
    fields: [{ key: 'itemId', label: 'Item', kind: 'ref', ref: R.items, required: true }, { key: 'unitOfMeasurementId', label: 'Satuan', kind: 'ref', ref: R.units, required: true }, { key: 'factorToBase', label: 'Faktor ke satuan dasar', kind: 'number', required: true }] },
  units: { title: 'Satuan', section: 'Data master', subtitle: 'Satuan ukur.', columns: ['code', 'name', 'type'],
    fields: [code, name, { key: 'type', label: 'Jenis', kind: 'enum', required: true, values: [['mass', 'Massa'], ['volume', 'Volume'], ['length', 'Panjang'], ['count', 'Jumlah']] }] },
  users: { title: 'User', section: 'Akun dan akses', subtitle: 'Akun tanpa data karyawan (mis. admin sistem).', columns: ['username', 'email', 'role', 'status'], fields: account },
  employees: { title: 'Karyawan', section: 'Akun dan akses', subtitle: 'Karyawan juga user. Atasan menandatangani dokumen yang dibuat karyawan.', columns: ['employeeNumber', 'firstName', 'lastName', 'username', 'supervisorId', 'status'],
    fields: [{ key: 'employeeNumber', label: 'NIK', kind: 'code', required: true }, { key: 'firstName', label: 'Nama depan', kind: 'text', required: true }, { key: 'middleName', label: 'Nama tengah', kind: 'text' },
      { key: 'lastName', label: 'Nama belakang', kind: 'text' }, { key: 'phoneNumber', label: 'Telepon', kind: 'text' }, { key: 'supervisorId', label: 'Atasan', kind: 'ref', ref: R.employees },
      ...account, { key: 'address', label: 'Alamat', kind: 'textarea' }] },
  jobdesks: { title: 'Jobdesk', section: 'Akun dan akses', subtitle: 'Peran pekerjaan; permission diberikan per jobdesk.', columns: ['code', 'name', 'description'],
    fields: [code, name, { key: 'description', label: 'Keterangan', kind: 'textarea' }] },
  assignments: { title: 'Penugasan jobdesk', section: 'Akun dan akses', subtitle: 'Jobdesk yang dipegang karyawan di satu lokasi, per rentang tanggal.', columns: ['employeeId', 'jobdeskId', 'locationId', 'validFrom', 'validUntil'],
    fields: [{ key: 'employeeId', label: 'Karyawan', kind: 'ref', ref: R.employees, required: true }, { key: 'jobdeskId', label: 'Jobdesk', kind: 'ref', ref: R.jobdesks, required: true }, { key: 'locationId', label: 'Lokasi', kind: 'ref', ref: R.locations, required: true }, ...validity] },
  'employee-permissions': { title: 'Permission tambahan', section: 'Akun dan akses', subtitle: 'Permission untuk satu karyawan di satu lokasi, di luar jobdesk-nya.', columns: ['employeeId', 'permissionId', 'locationId', 'validFrom', 'validUntil'],
    fields: [{ key: 'employeeId', label: 'Karyawan', kind: 'ref', ref: R.employees, required: true }, { key: 'permissionId', label: 'Permission', kind: 'ref', ref: R.permissions, required: true }, { key: 'locationId', label: 'Lokasi', kind: 'ref', ref: R.locations, required: true }, ...validity] },
  'orderable-items': { title: 'Item yang boleh dipesan', section: 'Akun dan akses', subtitle: 'Item yang boleh diminta lewat production order oleh pemegang jobdesk.', columns: ['jobdeskId', 'itemId', 'validFrom', 'validUntil'],
    fields: [{ key: 'jobdeskId', label: 'Jobdesk', kind: 'ref', ref: R.jobdesks, required: true }, { key: 'itemId', label: 'Item', kind: 'ref', ref: R.items, required: true }, ...validity] },
  numbering: { title: 'Penomoran dokumen', section: 'Data master', subtitle: 'Awalan dan nomor urut per jenis dokumen. Contoh: GRN-261130-0001 (awalan + %y%m%d + nomor).', columns: ['documentType', 'prefix', 'periodFormat', 'paddingLength', 'currentPeriod', 'currentValue'],
    fields: [{ key: 'documentType', label: 'Jenis dokumen', kind: 'enum', required: true, values: HEADER_TYPES.map(t => [t, HEADER_LABEL[t]] as [string, string]) },
      { key: 'prefix', label: 'Awalan', kind: 'code', required: true }, { key: 'periodFormat', label: 'Format periode', kind: 'code', help: 'Mis. %y%m%d (harian) atau %y%m (bulanan)' },
      { key: 'paddingLength', label: 'Panjang nomor', kind: 'int', required: true }, { key: 'currentPeriod', label: 'Periode berjalan', kind: 'code', readOnly: true }, { key: 'currentValue', label: 'Nomor terakhir', kind: 'int', required: true }] },
};

import type { IconName } from '@/views/components/icons';
import type { PermissionCode } from '@/models/PermissionCode';
import { REQUEST_TYPES } from '@/models/enums';
import { REQUEST_SLUG } from './links';

export interface NavItem { label: string; to: string; perm?: PermissionCode[] }
export interface NavSection { key: string; label: string; icon: IconName; to?: string; items?: NavItem[]; perm?: PermissionCode[] }

const REQUEST_LABEL = { production_order: 'Production order', production_return: 'Production return', production_reject: 'Production reject', internal_transfer: 'Internal transfer', outbound: 'Outbound' } as const;
const MASTER: PermissionCode[] = ['master_data.manage'];
const GROUP: PermissionCode[] = ['production_group.manage', 'master_data.manage'];
const ACCOUNT: PermissionCode[] = ['account.manage'];

/** Sidebar groups follow the documentation folders. Items are hidden when the person has none of `perm`. */
export const NAV: NavSection[] = [
  { key: 'dashboard', label: 'Dashboard', icon: 'dashboard', to: '/' },
  { key: 'tasks', label: 'Tugas saya', icon: 'task_alt', to: '/tasks' },
  { key: 'inbound', label: 'Inbound', icon: 'move_to_inbox', items: [
    { label: 'Surat jalan', to: '/inbound/delivery-notes' },
    { label: 'Incoming', to: '/inbound/incomings' },
    { label: 'Plotting', to: '/inbound/plottings' },
    { label: 'Put away', to: '/inbound/put-aways' },
  ] },
  { key: 'requests', label: 'Permintaan', icon: 'assignment', items: REQUEST_TYPES.map(t => ({ label: REQUEST_LABEL[t], to: `/requests/${REQUEST_SLUG[t]}` })) },
  { key: 'production', label: 'Produksi', icon: 'factory', items: [
    { label: 'Lembar harian', to: '/production/day-sheet' },
  ] },
  { key: 'movements', label: 'Pergerakan stok', icon: 'swap_horiz', items: [
    { label: 'Pindah bin', to: '/movements/stock-movements' },
    { label: 'Reklasifikasi item', to: '/movements/reclassifications' },
    { label: 'Stock reversal', to: '/movements/stock-reversals' },
  ] },
  { key: 'inventory', label: 'Inventori', icon: 'inventory_2', items: [
    { label: 'Peta gudang', to: '/inventory/map' },
    { label: 'Stok per bin dan batch', to: '/inventory/stock' },
    { label: 'Batch', to: '/inventory/batches' },
    { label: 'Designasi bin', to: '/inventory/designations' },
  ] },
  { key: 'records', label: 'Catatan', icon: 'fact_check', perm: ['records.view'], items: [
    { label: 'Semua dokumen', to: '/records/documents' },
    { label: 'Tanda tangan', to: '/records/sign-offs' },
    { label: 'Log aktivitas', to: '/records/activity' },
    { label: 'Log sistem', to: '/records/system-log' },
  ] },
  { key: 'master', label: 'Data master', icon: 'database', perm: [...MASTER, ...GROUP], items: [
    { label: 'Vendor', to: '/master/vendors', perm: MASTER },
    { label: 'Lokasi', to: '/master/locations', perm: MASTER },
    { label: 'Area lokasi', to: '/master/location-areas', perm: MASTER },
    { label: 'Brand per lokasi', to: '/master/location-brands', perm: MASTER },
    { label: 'Gudang', to: '/master/warehouses', perm: MASTER },
    { label: 'Gudang produksi', to: '/master/production-warehouses', perm: MASTER },
    { label: 'Produksi', to: '/master/productions', perm: MASTER },
    { label: 'Bin', to: '/master/bins', perm: MASTER },
    { label: 'Grup produksi', to: '/master/production-groups', perm: GROUP },
    { label: 'Anggota grup', to: '/master/production-group-members', perm: GROUP },
    { label: 'Brand grup', to: '/master/production-group-brands', perm: GROUP },
    { label: 'Bin retur produksi', to: '/master/production-return-bins', perm: GROUP },
    { label: 'Brand', to: '/master/brands', perm: MASTER },
    { label: 'Item type', to: '/master/item-types', perm: MASTER },
    { label: 'Item', to: '/master/items', perm: MASTER },
    { label: 'Konversi satuan', to: '/master/unit-conversions', perm: MASTER },
    { label: 'Satuan', to: '/master/units', perm: MASTER },
    { label: 'Penomoran dokumen', to: '/master/numbering', perm: MASTER },
  ] },
  { key: 'accounts', label: 'Akun dan akses', icon: 'manage_accounts', perm: ACCOUNT, items: [
    { label: 'User', to: '/master/users' },
    { label: 'Karyawan', to: '/master/employees' },
    { label: 'Jobdesk', to: '/master/jobdesks' },
    { label: 'Penugasan jobdesk', to: '/master/assignments' },
    { label: 'Permission jobdesk', to: '/accounts/permissions' },
    { label: 'Permission tambahan', to: '/master/employee-permissions' },
    { label: 'Item yang boleh dipesan', to: '/master/orderable-items' },
    { label: 'Sesi dan login', to: '/accounts/sessions' },
  ] },
];

export function findNavItem(path: string): { section: NavSection; item?: NavItem } | undefined {
  for (const section of NAV) {
    if (section.to && (section.to === '/' ? path === '/' : path.startsWith(section.to))) return { section };
    const item = section.items?.find(i => path === i.to || path.startsWith(`${i.to}/`));
    if (item) return { section, item };
  }
  return undefined;
}

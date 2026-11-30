// Permission codes are defined by the application (permissions.permission_code). Effective permissions of a
// person at a location = permissions of every jobdesk valid today there + employee_permissions valid today there.
// Signing is not a permission: only the creator's supervisor can sign or reject a document.

export const PERMISSIONS = [
  { code: 'delivery_note.manage', name: 'Surat jalan: buat dan ubah', group: 'Inbound' },
  { code: 'incoming.manage', name: 'Incoming: terima, hitung dan timbang', group: 'Inbound' },
  { code: 'plotting.manage', name: 'Plotting: rencanakan bin tujuan', group: 'Inbound' },
  { code: 'put_away.manage', name: 'Put away: buat dokumen put away', group: 'Inbound' },
  { code: 'floor.scan', name: 'Scan di lantai gudang (put away, picking, pindah bin)', group: 'Gudang' },
  { code: 'production_order.manage', name: 'Production order: buat permintaan', group: 'Permintaan' },
  { code: 'production_return.manage', name: 'Production return: buat permintaan', group: 'Permintaan' },
  { code: 'production_reject.manage', name: 'Production reject: buat permintaan', group: 'Permintaan' },
  { code: 'internal_transfer.manage', name: 'Internal transfer: buat permintaan', group: 'Permintaan' },
  { code: 'outbound.manage', name: 'Outbound: buat permintaan', group: 'Permintaan' },
  { code: 'allocation.manage', name: 'Alokasi: cadangkan stok bin', group: 'Gudang' },
  { code: 'picking.manage', name: 'Picking: buat dokumen picking', group: 'Gudang' },
  { code: 'handover.manage', name: 'Handover: buat dokumen serah terima', group: 'Gudang' },
  { code: 'handover.receive', name: 'Handover: terima barang', group: 'Produksi' },
  { code: 'day_sheet.manage', name: 'Lembar harian: buka dan ajukan', group: 'Produksi' },
  { code: 'day_sheet.record', name: 'Lembar harian: catat pemakaian, reject, waste, retur', group: 'Produksi' },
  { code: 'stock_movement.manage', name: 'Pindah bin (stock movement)', group: 'Pergerakan stok' },
  { code: 'item_reclassification.manage', name: 'Reklasifikasi item', group: 'Pergerakan stok' },
  { code: 'stock_reversal.manage', name: 'Stock reversal', group: 'Pergerakan stok' },
  { code: 'batch.quality', name: 'Status kualitas batch (hold / reject)', group: 'Inventori' },
  { code: 'bin_designation.manage', name: 'Designasi bin', group: 'Inventori' },
  { code: 'production_group.manage', name: 'Grup produksi, anggota dan brand grup', group: 'Data master' },
  { code: 'master_data.manage', name: 'Data master', group: 'Data master' },
  { code: 'account.manage', name: 'User, karyawan, jobdesk dan permission', group: 'Akun' },
  { code: 'records.view', name: 'Lihat semua dokumen dan log', group: 'Catatan' },
] as const;

export type PermissionCode = (typeof PERMISSIONS)[number]['code'];

export const ALL_PERMISSION_CODES: PermissionCode[] = PERMISSIONS.map(p => p.code);

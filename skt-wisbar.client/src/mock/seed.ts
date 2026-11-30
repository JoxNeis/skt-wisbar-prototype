// Demo data for the prototype: one plant (Surabaya) with its warehouses, bins, items, people and documents in
// every state. Stock is never typed in: it comes from signed put aways (and pickings), so every bin inventory
// is exactly the sum of its signed stock lines, as in the real database. Dates are relative to today.
import type { MockDatabase, Row } from './database';

type Id = number;

const HASH: Record<string, string> = {
  'admin': 'sha256$bf6b5bdb74c79ece9fc0ad0ac9fb0359f9555d4f35a83b2e6ec69ae99e09603d',
  'agus.pratama': 'sha256$5b81fbd482dfd333bcef64dd33cf984595e380ee10c3c70c8fc09947b543a5d4',
  'budi.santoso': 'sha256$ad6e83c4312dbd841e2c31e9da283169968173b9c955a31d4d7689ed85ec4c13',
  'dewi.lestari': 'sha256$9a2652d75923be4e2fe32cfea9fddc5ec0c20fcb09ccf02e65c275718b5b09f7',
  'bayu.saputra': 'sha256$f64be1156fa225aa88f922da0cde7c0fa907bb960bc293cc5622867c0e787848',
  'rina.wijaya': 'sha256$f19da43d200e11edfd1f5db53672b79874fefbc1c2d2c37870ac5a7431a6d210',
  'hendra.gunawan': 'sha256$48483731ed4d83797b8e237406912ffdd18e059275ad062b175b006857bcfa8f',
  'maya.kusuma': 'sha256$0e1b06a03292a195ec4480ba449fbedd0de791672ce802f9622dc591e0913611',
  'sari.putri': 'sha256$b9676c4058ab3252efce4bc98c19ba1fd8a6f8f49c22d39d9fa2d9a65074939d',
  'yusuf.hidayat': 'sha256$83cffb560dd4a2051ead5ddda71c507c4fb72cea08e1b7c7d10c4e98632396b6',
  'joko.susilo': 'sha256$6d168175ef677600c476de1d2de36e00db6a30d52be661dce956616ec656845e',
  'wati.rahayu': 'sha256$2c1ea5a08c7081e882e21873a2c0f5ed19e34c7c957d5ccbae00123f49cd7a00',
  'rudi.hartono': 'sha256$c9d7410f9392e3fbfde949b48171446dc582de8261b78c73c4e459e3cb80403e',
  'lina.marlina': 'sha256$60a2f6e96fe16395cd3438ceff0cd9550a879fccbe46a5b39380a2593abd0759',
};

const PREFIX: Record<string, string> = {
  delivery_note: 'SJ', incoming: 'INC', put_away: 'PA', picking: 'PCK', handover: 'HO', production_order: 'PO',
  production_return: 'PR', internal_transfer: 'IT', outbound: 'OB', production_reject: 'PRJ', stock_movement: 'SM',
  item_reclassification: 'IR', stock_reversal: 'SR', production_group_usage: 'LH', employee: 'EMP',
};

const PERMISSION_NAMES: Array<[string, string]> = [
  ['delivery_note.manage', 'Surat jalan: buat dan ubah'], ['incoming.manage', 'Incoming: terima, hitung dan timbang'],
  ['plotting.manage', 'Plotting: rencanakan bin tujuan'], ['put_away.manage', 'Put away: buat dokumen put away'],
  ['floor.scan', 'Scan di lantai gudang (put away, picking, pindah bin)'], ['production_order.manage', 'Production order: buat permintaan'],
  ['production_return.manage', 'Production return: buat permintaan'], ['production_reject.manage', 'Production reject: buat permintaan'],
  ['internal_transfer.manage', 'Internal transfer: buat permintaan'], ['outbound.manage', 'Outbound: buat permintaan'],
  ['allocation.manage', 'Alokasi: cadangkan stok bin'], ['picking.manage', 'Picking: buat dokumen picking'],
  ['handover.manage', 'Handover: buat dokumen serah terima'], ['handover.receive', 'Handover: terima barang'],
  ['day_sheet.manage', 'Lembar harian: buka dan ajukan'], ['day_sheet.record', 'Lembar harian: catat pemakaian, reject, waste, retur'],
  ['stock_movement.manage', 'Pindah bin (stock movement)'], ['item_reclassification.manage', 'Reklasifikasi item'],
  ['stock_reversal.manage', 'Stock reversal'], ['batch.quality', 'Status kualitas batch (hold / reject)'],
  ['bin_designation.manage', 'Designasi bin'], ['production_group.manage', 'Grup produksi, anggota dan brand grup'],
  ['master_data.manage', 'Data master'], ['account.manage', 'User, karyawan, jobdesk dan permission'],
  ['records.view', 'Lihat semua dokumen dan log'],
];

export function seedDatabase(db: MockDatabase) {
  // ------------------------------------------------------------------ time helpers (WIB, UTC+7)
  const todayLocal = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const day = (offset: number) => {
    const d = new Date(`${todayLocal}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };
  /** UTC timestamp for a local WIB hour on a day offset from today */
  const at = (offset: number, hour: number, minute = 0) => {
    const d = new Date(`${day(offset)}T00:00:00Z`);
    d.setUTCHours(hour - 7, minute);
    const now = new Date();
    return (d > now ? now : d).toISOString().replace(/\.\d{3}Z$/, 'Z');
  };
  const hex = (n = 64) => [...crypto.getRandomValues(new Uint8Array(n / 2))].map(b => b.toString(16).padStart(2, '0')).join('');

  const ins = (table: string, row: Row) => db.insert(table, row) as Row & { id: Id };
  const id = (table: string, row: Row) => ins(table, row).id;

  // ------------------------------------------------------------------ units
  const unit: Record<string, Id> = {};
  for (const [code, name, type] of [
    ['kg', 'Kilogram', 'mass'], ['g', 'Gram', 'mass'], ['L', 'Liter', 'volume'], ['m', 'Meter', 'length'],
    ['pcs', 'Pieces', 'count'], ['box', 'Box', 'count'], ['sak', 'Sak', 'count'], ['roll', 'Roll', 'count'], ['pallet', 'Pallet', 'count'],
  ]) unit[code] = id('unit_of_measurements', { code, name, type });

  // ------------------------------------------------------------------ organizations
  const SBY = id('locations', { code: 'SBY', name: 'Surabaya Plant', address: 'Jl. Rungkut Industri III No. 12, Surabaya', type: 'inhouse', time_zone: 'wib' });
  const MKS = id('locations', { code: 'MKS', name: 'Makassar Plant (TPO)', address: 'Kawasan Industri Makassar Blok C-7', type: 'tpo', time_zone: 'wita' });
  const vendor = (code: string, name: string, type: string, address: string) => id('vendors', { code, name, type, address });
  const V_KKO = vendor('VND-KKO', 'PT Kakao Nusantara', 'supplier', 'Jl. Raya Kakao 8, Jember');
  const V_GLA = vendor('VND-GLA', 'PT Gula Manis Jaya', 'supplier', 'Jl. Tebu Raya 21, Kediri');
  const V_SSU = vendor('VND-SSU', 'PT Susu Segar Abadi', 'supplier', 'Jl. Peternakan 4, Malang');
  const V_KMS = vendor('VND-KMS', 'PT Kemasan Prima', 'supplier', 'Jl. Industri Karton 9, Sidoarjo');
  const V_TPG = vendor('VND-TPG', 'PT Tepung Jaya', 'supplier', 'Jl. Pelabuhan 3, Gresik');
  vendor('VND-LOG', 'CV Logistik Cepat', 'logistics', 'Jl. Margomulyo 45, Surabaya');

  const area = (location_id: Id, code: string, name: string) => id('location_areas', { location_id, code, name });
  const A_GDG = area(SBY, 'A-GDG', 'Area Gudang');
  const A_PRD = area(SBY, 'A-PRD', 'Area Produksi');
  const A_KRT = area(SBY, 'A-KRT', 'Area Karantina');
  area(MKS, 'A-GDG', 'Area Gudang Makassar');

  // ------------------------------------------------------------------ permissions and jobdesks
  const perm: Record<string, Id> = {};
  for (const [code, name] of PERMISSION_NAMES) perm[code] = id('permissions', { permission_code: code, name });
  const jobdesk = (code: string, name: string, description: string, permissions: string[]) => {
    const j = id('jobdesks', { code, name, description });
    for (const p of permissions) ins('jobdesk_permissions', { jobdesk_id: j, permission_id: perm[p], valid_from: '2025-01-01' });
    return j;
  };
  const J_LDR = jobdesk('LOG-LDR', 'Logistic Leader', 'Memimpin logistik; menandatangani dokumen Logistic Supervisor dan menetapkan designasi bin', ['bin_designation.manage', 'batch.quality', 'records.view']);
  const J_SPV = jobdesk('LOG-SPV', 'Logistic Supervisor', 'Atasan staf gudang; menandatangani atau menolak dokumen mereka', ['records.view', 'batch.quality', 'bin_designation.manage']);
  const J_WHA = jobdesk('WH-ADM', 'Warehouse Admin', 'Mencatat surat jalan dan incoming; membuat plotting, put away, alokasi, picking dan handover', [
    'delivery_note.manage', 'incoming.manage', 'plotting.manage', 'put_away.manage', 'floor.scan', 'allocation.manage', 'picking.manage', 'handover.manage',
    'internal_transfer.manage', 'outbound.manage', 'stock_movement.manage', 'item_reclassification.manage', 'stock_reversal.manage', 'records.view']);
  const J_WHS = jobdesk('WH-STF', 'Warehouse Staff', 'Menghitung, scan, menimbang, picking dan memindahkan pallet', ['floor.scan', 'incoming.manage', 'handover.receive']);
  const J_PRA = jobdesk('PRD-ADM', 'Production Admin', 'Membuat production order, return, reject dan lembar harian', ['production_order.manage', 'production_return.manage', 'production_reject.manage', 'day_sheet.manage', 'day_sheet.record', 'records.view']);
  const J_LPU = jobdesk('LPU', 'Lead Production Unit', 'Atasan staf produksi; menandatangani atau menolak dokumen mereka', ['production_group.manage', 'day_sheet.record', 'records.view']);
  const J_STG = jobdesk('STG-STF', 'Staging Staff', 'Menerima material di staging, memberikan ke grup dan menerima retur', ['day_sheet.record', 'handover.receive', 'floor.scan', 'plotting.manage', 'put_away.manage']);
  const J_MBR = jobdesk('PRD-MBR', 'Production Group Member', 'Mengambil material untuk produksi dan mengembalikan sisa', []);
  const J_SIT = jobdesk('SITE-ADM', 'Site Admin', 'Memelihara data master: user, bin, designasi, brand dan item', ['master_data.manage', 'account.manage', 'production_group.manage', 'bin_designation.manage', 'records.view']);
  jobdesk('PE', 'Process Engineer', 'Memantau proses produksi', ['records.view']);

  // ------------------------------------------------------------------ people
  const ADMIN = id('users', { username: 'admin', password_hash: HASH.admin, email: 'admin@wisbar.local', role: 'super_admin', last_password_changed_at: at(-60, 9) });
  const person = (username: string, number: string, first: string, last: string, supervisor: Id | null, jobdeskId: Id, role = 'normal') => {
    const e = id('employees', {
      username, password_hash: HASH[username], email: `${username}@wisbar.local`, role, last_password_changed_at: at(-40, 9),
      employee_number: number, first_name: first, last_name: last, supervisor_id: supervisor, phone_number: `0812${number.slice(-4)}0000`,
    });
    ins('employee_jobdesks', { employee_id: e, jobdesk_id: jobdeskId, location_id: SBY, valid_from: '2025-01-01' });
    return e;
  };
  const HENDRA = person('hendra.gunawan', 'EMP-1001', 'Hendra', 'Gunawan', null, J_LDR);
  const RINA = person('rina.wijaya', 'EMP-1002', 'Rina', 'Wijaya', HENDRA, J_SPV);
  const BUDI = person('budi.santoso', 'EMP-1003', 'Budi', 'Santoso', RINA, J_WHA);
  const DEWI = person('dewi.lestari', 'EMP-1004', 'Dewi', 'Lestari', RINA, J_WHS);
  const BAYU = person('bayu.saputra', 'EMP-1005', 'Bayu', 'Saputra', RINA, J_WHS);
  const SARI = person('sari.putri', 'EMP-2001', 'Sari', 'Putri', null, J_LPU);
  const MAYA = person('maya.kusuma', 'EMP-2002', 'Maya', 'Kusuma', SARI, J_PRA);
  const YUSUF = person('yusuf.hidayat', 'EMP-2003', 'Yusuf', 'Hidayat', SARI, J_STG);
  const JOKO = person('joko.susilo', 'EMP-2101', 'Joko', 'Susilo', SARI, J_MBR);
  const WATI = person('wati.rahayu', 'EMP-2102', 'Wati', 'Rahayu', SARI, J_MBR);
  const RUDI = person('rudi.hartono', 'EMP-2103', 'Rudi', 'Hartono', SARI, J_MBR);
  const LINA = person('lina.marlina', 'EMP-2104', 'Lina', 'Marlina', SARI, J_MBR);
  const AGUS = person('agus.pratama', 'EMP-9001', 'Agus', 'Pratama', HENDRA, J_SIT, 'site_admin');
  ins('user_admin_sites', { user_id: AGUS, location_id: SBY });
  // Dewi covers stock reversals while the admin is on leave: an extra grant at one location
  ins('employee_permissions', { employee_id: DEWI, permission_id: perm['stock_movement.manage'], location_id: SBY, valid_from: day(-7), valid_until: day(30) });

  // ------------------------------------------------------------------ brands, item types, items
  const B_CHM = id('brands', { code: 'CHM', name: 'ChocoMax', valid_from: '2025-01-01' });
  const B_WFC = id('brands', { code: 'WFC', name: 'Wafer Crunch', valid_from: '2025-01-01' });
  ins('location_brands', { location_id: SBY, brand_id: B_CHM, valid_from: '2025-01-01', administered_by: AGUS });
  ins('location_brands', { location_id: SBY, brand_id: B_WFC, valid_from: '2025-01-01', administered_by: AGUS });

  const T_RAW = id('item_types', { code: 'RAW', name: 'Bahan Baku', default_unit_of_measurement_id: unit.kg, default_days_to_expiry: 365, need_pallet: 1, need_weighing: 1 });
  const T_PKG = id('item_types', { code: 'PKG', name: 'Bahan Kemas', default_unit_of_measurement_id: unit.pcs, default_days_to_expiry: 730, need_pallet: 1, need_weighing: 0 });
  const T_ADD = id('item_types', { code: 'ADD', name: 'Bahan Tambahan', default_unit_of_measurement_id: unit.kg, default_days_to_expiry: 180, need_pallet: 0, need_weighing: 0 });

  const factor: Record<Id, Record<Id, number>> = {};
  const itemCode: Record<Id, string> = {};
  const baseUnit: Record<Id, Id> = {};
  const shelf: Record<Id, number> = {};
  const item = (code: string, name: string, brand: Id, type: Id, base: string, days: number, conversions: Array<[string, number]>, fa?: string) => {
    const i = id('items', { code, name, brand_id: brand, item_type_id: type, unit_of_measurement_id: unit[base], days_to_expiry: null, valid_from: '2025-01-01', fa_code: fa ?? null });
    itemCode[i] = code; baseUnit[i] = unit[base]; shelf[i] = days; factor[i] = { [unit[base]]: 1 };
    for (const [u, f] of conversions) { ins('item_unit_conversions', { item_id: i, unit_of_measurement_id: unit[u], factor_to_base: f }); factor[i][unit[u]] = f; }
    return i;
  };
  const I_COCOA = item('ITM-6001', 'Bubuk Kakao', B_CHM, T_RAW, 'kg', 365, [['box', 25], ['sak', 50]], 'FA-RM-6001');
  const I_SUGAR = item('ITM-6002', 'Gula Pasir', B_CHM, T_RAW, 'kg', 365, [['sak', 50]]);
  const I_MILK = item('ITM-6003', 'Susu Bubuk', B_CHM, T_RAW, 'kg', 365, [['box', 20]]);
  const I_CARTON = item('ITM-7001', 'Karton ChocoMax 24', B_CHM, T_PKG, 'pcs', 730, [['box', 100]]);
  const I_FLOUR = item('ITM-6101', 'Tepung Terigu', B_WFC, T_RAW, 'kg', 365, [['sak', 25]]);
  const I_LECI = item('ITM-6102', 'Lesitin', B_WFC, T_ADD, 'kg', 180, [['box', 10]]);
  const I_WRAP = item('ITM-7101', 'Plastik Wrap Wafer', B_WFC, T_PKG, 'roll', 730, [['box', 6]]);
  for (const i of [I_COCOA, I_SUGAR, I_MILK, I_CARTON, I_FLOUR, I_LECI, I_WRAP]) ins('jobdesk_orderable_items', { jobdesk_id: J_PRA, item_id: i, valid_from: '2025-01-01' });
  const base = (itemId: Id, unitId: Id, amount: number) => Math.round(amount * (factor[itemId][unitId] ?? 1) * 1000) / 1000;

  // ------------------------------------------------------------------ facilities and bins
  const WH_UTM = id('warehouses', { code: 'WH-UTM', name: 'Gudang Utama', location_area_id: A_GDG, location_id: SBY, warehouse_type: 'main' });
  const WH_UT2 = id('warehouses', { code: 'WH-UT2', name: 'Gudang Utama 2', location_area_id: A_GDG, location_id: SBY, warehouse_type: 'main' });
  const WH_KRT = id('warehouses', { code: 'WH-KRT', name: 'Gudang Karantina', location_area_id: A_KRT, location_id: SBY, warehouse_type: 'quarantine' });
  const PRD = id('productions', { code: 'PRD-CHO', name: 'Produksi Cokelat', location_area_id: A_PRD, location_id: SBY });
  const WH_STG = id('production_warehouses', { code: 'WH-STG', name: 'Staging Produksi Cokelat', location_area_id: A_PRD, location_id: SBY, storage_type: 'staging', production_id: PRD });
  const WH_RTR = id('production_warehouses', { code: 'WH-RTR', name: 'Retur Produksi Cokelat', location_area_id: A_PRD, location_id: SBY, storage_type: 'return', production_id: PRD });

  const bin: Record<string, Id> = {};
  let seq = 0;
  const mkBin = (warehouse_id: Id, code: string, type: string, maxPallet: number, hall: string | null = null, column: string | null = null, position: string | null = null) => {
    bin[code] = id('warehouse_bins', { warehouse_id, code, name: `Bin ${code}`, type, maximum_pallet_amount: maxPallet, sort_sequence: ++seq * 10, hall, column, position, is_active: 1 });
    return bin[code];
  };
  mkBin(WH_UTM, 'BUF-01', 'buffer', 6);
  mkBin(WH_UTM, 'BUF-02', 'buffer', 6);
  for (const [hall, cols] of [['A', 4], ['B', 3]] as const) {
    for (let c = 1; c <= cols; c++) for (const p of ['1', '2']) mkBin(WH_UTM, `${hall}-0${c}-${p}`, 'storage', 4, hall, `0${c}`, p);
  }
  mkBin(WH_UTM, 'STG-OUT', 'staging', 8);
  for (const [c, p] of [['01', '1'], ['01', '2'], ['02', '1'], ['02', '2']]) mkBin(WH_UT2, `C-${c}-${p}`, 'storage', 4, 'C', c, p);
  for (const q of ['Q-01', 'Q-02', 'Q-03', 'Q-04']) mkBin(WH_KRT, q, 'quarantine', 4);
  for (const s of ['S-01', 'S-02', 'S-03', 'S-04']) mkBin(WH_STG, s, 'staging', 3);
  for (const r of ['R-01', 'R-02', 'R-03']) mkBin(WH_RTR, r, 'storage', 2);
  for (const r of ['R-01', 'R-02', 'R-03']) ins('production_return_bins', { production_id: PRD, warehouse_id: WH_RTR, storage_type: 'return', warehouse_bin_id: bin[r], valid_from: '2025-01-01', assigned_by: SARI });
  // inactive bin for maintenance
  db.update('warehouse_bins', bin['B-03-2'], { is_active: 0 });

  const designate = (code: string, itemId: Id, maximum: number) => ins('warehouse_bin_designations', { warehouse_bin_id: bin[code], item_id: itemId, maximum_amount: maximum, valid_from: '2025-01-01', designated_by: HENDRA });
  designate('A-01-1', I_COCOA, 1000); designate('A-01-2', I_COCOA, 1000); designate('A-04-2', I_COCOA, 1000);
  designate('A-02-1', I_SUGAR, 1500); designate('A-02-2', I_SUGAR, 1500);
  designate('A-03-1', I_MILK, 800); designate('A-03-2', I_MILK, 800);
  designate('A-04-1', I_CARTON, 5000);
  designate('B-01-1', I_FLOUR, 2000); designate('B-01-2', I_FLOUR, 2000);
  designate('B-02-1', I_LECI, 300); designate('B-02-2', I_WRAP, 120);
  designate('C-01-1', I_COCOA, 1000); designate('C-01-2', I_SUGAR, 1500);

  // ------------------------------------------------------------------ production groups
  const G_PGI = id('production_groups', { production_id: PRD, code: 'GRP-PGI', name: 'Grup Pagi' });
  const G_SNG = id('production_groups', { production_id: PRD, code: 'GRP-SNG', name: 'Grup Siang' });
  for (const g of [G_PGI, G_SNG]) ins('production_group_brands', { production_group_id: g, brand_id: B_CHM, valid_from: '2025-01-01', administered_by: SARI });
  for (const [g, e] of [[G_PGI, JOKO], [G_PGI, WATI], [G_SNG, RUDI], [G_SNG, LINA]]) ins('production_group_members', { production_group_id: g, employee_id: e, valid_from: '2025-01-01' });

  // ------------------------------------------------------------------ document numbering
  const sequence: Record<string, Id> = {};
  for (const [type, prefix] of Object.entries(PREFIX)) sequence[type] = id('document_sequences', { document_type: type, prefix, period_format: '%y%m%d', current_value: 0, padding_length: 4 });
  // The seed writes documents out of date order, so it counts per day itself; each sequence is left at its
  // latest day, as if the documents had been numbered in time order.
  const counters: Record<string, Record<string, number>> = {};
  const nextNumber = (type: string, onDay: string) => {
    const s = db.get('document_sequences', sequence[type])!;
    const period = onDay.slice(2, 4) + onDay.slice(5, 7) + onDay.slice(8, 10);
    const perDay = (counters[type] ??= {});
    const value = (perDay[period] ?? 0) + 1;
    perDay[period] = value;
    if (!s.current_period || String(s.current_period) <= period) db.update('document_sequences', sequence[type], { current_period: period, current_value: value });
    return `${s.prefix}${period}${String(value).padStart(Number(s.padding_length), '0')}`;
  };

  // ------------------------------------------------------------------ document helpers
  interface DocOpts { createdBy: Id; on: number; hour?: number; signedBy?: Id | null; remarks?: string | null; [k: string]: unknown }
  const header = (table: string, type: string, { createdBy, on, hour = 8, signedBy, remarks, ...rest }: DocOpts) => {
    const created = at(on, hour);
    const row = ins(table, { ...rest, transaction_header_type: type, location_id: SBY, document_number: nextNumber(type, day(on)), status: signedBy ? 'signed' : 'unsigned', remarks: remarks ?? null, created_by: createdBy, created_at: created, updated_at: created });
    if (signedBy) ins('transaction_header_sign_offs', { transaction_header_id: row.id, decision: 'signed', signed_by: signedBy, signed_at: at(on, hour + 1), hash_algorithm: 'hmac-sha256', hash_key: hex() });
    return row.id;
  };
  const line = (table: string, headerId: Id, headerType: string, fields: Row, on: number, hour = 9) =>
    id(table, { ...fields, transaction_header_id: headerId, transaction_header_type: headerType, occurred_at: at(on, hour) });

  const inventoryOf = (binId: Id, batchId: Id) => {
    const found = db.select('warehouse_bin_inventories', { warehouse_bin_id: binId, batch_id: batchId })[0];
    return found ? Number(found.id) : id('warehouse_bin_inventories', { warehouse_bin_id: binId, batch_id: batchId, current_amount: 0, current_pallet_amount: 0 });
  };
  const applyStock = (invId: Id, type: 'in' | 'out', amount: number, pallets: number, when: string) => {
    const inv = db.get('warehouse_bin_inventories', invId)!;
    const before = Number(inv.current_amount);
    const after = Math.round((before + (type === 'in' ? amount : -amount)) * 1000) / 1000;
    const pal = Math.max(0, Number(inv.current_pallet_amount) + (type === 'in' ? pallets : -pallets));
    db.update('warehouse_bin_inventories', invId, {
      current_amount: after, current_pallet_amount: after > 0 ? pal : 0,
      filled_at: before <= 0 && after > 0 ? when : inv.filled_at, depleted_at: after <= 0 ? when : inv.depleted_at,
    });
  };

  const batch = (itemId: Id, origin: Id, code: string, productionDate: string, status = 'released', expiry?: string) => {
    const d = new Date(`${productionDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + shelf[itemId]);
    return id('batches', { item_id: itemId, origin_organization_id: origin, batch_code: code, production_date: productionDate, expiry_date: expiry ?? d.toISOString().slice(0, 10), quality_status: status, administered_by: BUDI });
  };

  interface InLine { itemId: Id; batchId: Id; unit: string; amount: number; rejected?: { amount: number; reason: string } }
  /** Delivery note (signed) → incoming (signed) with weighing → plottings → put away (signed). Returns the incoming lines. */
  const receive = (from: Id, deliveryNumber: string, on: number, lines: InLine[], plan: Array<{ line: number; bin: string; amount: number; pallets: number; rejected?: boolean }>) => {
    const dn = header('delivery_notes', 'delivery_note', { createdBy: BUDI, on: on - 1, hour: 14, signedBy: RINA, delivery_number: deliveryNumber, delivery_date: day(on - 1), from_organization_id: from, to_organization_id: SBY, vehicle_plate_number: 'L 8123 AB', estimated_arrival_date: day(on), service_name: 'CV Logistik Cepat' });
    const dnLines = lines.map(l => line('delivery_note_details', dn, 'delivery_note', { delivery_note_id: dn, item_id: l.itemId, batch_id: l.batchId, amount: l.amount, unit_of_measurement_id: unit[l.unit] }, on - 1, 14));
    const inc = header('incomings', 'incoming', { createdBy: BUDI, on, hour: 8, signedBy: RINA, delivery_note_id: dn, from_organization_id: from, to_organization_id: SBY, vehicle_plate_number: 'L 8123 AB', driver_name: 'Slamet', actual_arrival_date: day(on), service_name: 'CV Logistik Cepat' });
    const incLines: Array<{ id: Id; batchId: Id; itemId: Id; base: number }> = [];
    lines.forEach((l, i) => {
      const accepted = l.amount - (l.rejected?.amount ?? 0);
      const mk = (amount: number, acceptance: string, reason: string | null) => {
        const b = base(l.itemId, unit[l.unit], amount);
        const lid = line('incoming_details', inc, 'incoming', { incoming_id: inc, delivery_note_id: dn, delivery_note_detail_id: dnLines[i], batch_id: l.batchId, amount, unit_of_measurement_id: unit[l.unit], base_amount: b, acceptance, reject_reason: reason }, on, 9);
        incLines.push({ id: lid, batchId: l.batchId, itemId: l.itemId, base: b });
        return lid;
      };
      const acc = mk(accepted, 'accepted', null);
      if (l.rejected) mk(l.rejected.amount, 'rejected', l.rejected.reason);
      if ([I_COCOA, I_SUGAR, I_MILK, I_FLOUR].includes(l.itemId)) {
        const net = base(l.itemId, unit[l.unit], accepted);
        line('weighings', inc, 'incoming', { incoming_id: inc, incoming_detail_id: acc, box_count: Math.max(1, Math.round(net / 25)), written_net_weight: net, written_gross_weight: net + 12, actual_packaging_weight: 12, actual_gross_weight: net + 12 - (l.itemId === I_SUGAR ? 1.5 : 0), weight_unit_of_measurement_id: unit.kg, moisture_content: 4.2, weighed_by: DEWI }, on, 9);
      }
    });
    const pa = header('put_aways', 'put_away', { createdBy: BUDI, on, hour: 11, signedBy: RINA, source_header_id: inc, source_header_type: 'incoming' });
    for (const p of plan) {
      const src = incLines[p.line];
      const inv = inventoryOf(bin[p.bin], src.batchId);
      const plot = id('plottings', { warehouse_bin_inventory_id: inv, batch_id: src.batchId, amount: p.amount, reserved_by: BUDI, reserved_at: at(on, 10), source_transaction_id: src.id, source_transaction_type: 'incoming_detail', source_header_id: inc, source_header_type: 'incoming', status: 'put_away' });
      line('put_away_details', pa, 'put_away', { put_away_id: pa, source_header_id: inc, plotting_id: plot, warehouse_bin_inventory_id: inv, type: 'in', amount: p.amount, pallet_count: p.pallets, moved_by: DEWI }, on, 11);
      applyStock(inv, 'in', p.amount, p.pallets, at(on, 12));
    }
    return { dn, inc, incLines };
  };

  // ------------------------------------------------------------------ history: stock that is in the bins today
  const COC_OLD = batch(I_COCOA, V_KKO, 'COC-2512', day(-353));
  const MLK_OLD = batch(I_MILK, V_SSU, 'MLK-2511', day(-368));
  receive(V_KKO, 'KKO/SJ/0981', -40, [
    { itemId: I_COCOA, batchId: COC_OLD, unit: 'kg', amount: 150 },
    { itemId: I_MILK, batchId: MLK_OLD, unit: 'kg', amount: 60 },
  ], [{ line: 0, bin: 'A-04-2', amount: 150, pallets: 1 }, { line: 1, bin: 'A-03-2', amount: 60, pallets: 1 }]);

  const COC_A = batch(I_COCOA, V_KKO, 'COC-2610', day(-50));
  const MLK_A = batch(I_MILK, V_SSU, 'MLK-2610', day(-45));
  receive(V_KKO, 'KKO/SJ/1044', -10, [
    { itemId: I_COCOA, batchId: COC_A, unit: 'box', amount: 32 },
    { itemId: I_MILK, batchId: MLK_A, unit: 'box', amount: 20 },
  ], [{ line: 0, bin: 'A-01-1', amount: 400, pallets: 2 }, { line: 0, bin: 'A-01-2', amount: 400, pallets: 2 }, { line: 1, bin: 'A-03-1', amount: 400, pallets: 2 }]);

  const SGR_A = batch(I_SUGAR, V_GLA, 'SGR-2611', day(-20));
  receive(V_GLA, 'GMJ-2611-077', -6, [{ itemId: I_SUGAR, batchId: SGR_A, unit: 'sak', amount: 24 }], [{ line: 0, bin: 'A-02-1', amount: 1200, pallets: 3 }]);

  const CTN_A = batch(I_CARTON, V_KMS, 'CTN-2611', day(-15));
  receive(V_KMS, 'KMS/DO/5521', -5, [{ itemId: I_CARTON, batchId: CTN_A, unit: 'box', amount: 32, rejected: { amount: 2, reason: 'Box basah dan sobek' } }],
    [{ line: 0, bin: 'A-04-1', amount: 3000, pallets: 3 }, { line: 1, bin: 'Q-01', amount: 200, pallets: 1 }]);

  const FLR_A = batch(I_FLOUR, V_TPG, 'FLR-2611', day(-12));
  const LEC_A = batch(I_LECI, V_TPG, 'LEC-2611', day(-30));
  receive(V_TPG, 'TPG-SJ-30412', -3, [
    { itemId: I_FLOUR, batchId: FLR_A, unit: 'sak', amount: 60 },
    { itemId: I_LECI, batchId: LEC_A, unit: 'box', amount: 20 },
  ], [{ line: 0, bin: 'B-01-1', amount: 1500, pallets: 3 }, { line: 1, bin: 'B-02-1', amount: 200, pallets: 1 }]);

  // ------------------------------------------------------------------ yesterday: a production order delivered to staging
  const poY = header('production_orders', 'production_order', { createdBy: MAYA, on: -2, hour: 15, signedBy: SARI, request_status: 'completed', production_id: PRD, production_date: day(-1), required_at: at(-1, 6) });
  const poLines = [
    { itemId: I_COCOA, amount: 120, inv: inventoryOf(bin['A-04-2'], COC_OLD), batchId: COC_OLD, stage: 'S-01' },
    { itemId: I_SUGAR, amount: 200, inv: inventoryOf(bin['A-02-1'], SGR_A), batchId: SGR_A, stage: 'S-02' },
  ].map(l => ({ ...l, detail: line('request_details', poY, 'production_order', { request_id: poY, item_id: l.itemId, batch_id: null, amount: l.amount, unit_of_measurement_id: baseUnit[l.itemId], base_amount: l.amount }, -2, 15) }));
  const pkY = header('pickings', 'picking', { createdBy: BUDI, on: -1, hour: 6, signedBy: RINA, request_id: poY, from_warehouse_id: WH_UTM });
  const pkLines = poLines.map(l => {
    const alloc = id('allocations', { warehouse_bin_inventory_id: l.inv, batch_id: l.batchId, amount: l.amount, reserved_by: BUDI, reserved_at: at(-2, 16), request_detail_id: l.detail, request_id: poY, status: 'picked' });
    const pd = line('picking_details', pkY, 'picking', { picking_id: pkY, request_id: poY, allocation_id: alloc, warehouse_bin_inventory_id: l.inv, type: 'out', amount: l.amount, pallet_count: 1, moved_by: DEWI }, -1, 6);
    applyStock(l.inv, 'out', l.amount, 1, at(-1, 6, 30));
    return { ...l, pd };
  });
  const hoY = header('handovers', 'handover', { createdBy: BUDI, on: -1, hour: 7, signedBy: RINA, request_id: poY, request_type: 'production_order', picking_id: pkY, from_warehouse_id: WH_UTM, to_warehouse_id: WH_STG, handed_by: DEWI, received_by: YUSUF, handed_over_at: at(-1, 7) });
  const paY = header('put_aways', 'put_away', { createdBy: YUSUF, on: -1, hour: 7, signedBy: SARI, source_header_id: hoY, source_header_type: 'handover' });
  for (const l of pkLines) {
    const hd = line('handover_details', hoY, 'handover', { handover_id: hoY, picking_id: pkY, picking_detail_id: l.pd, amount: l.amount, unit_of_measurement_id: baseUnit[l.itemId], base_amount: l.amount }, -1, 7);
    const inv = inventoryOf(bin[l.stage], l.batchId);
    const plot = id('plottings', { warehouse_bin_inventory_id: inv, batch_id: l.batchId, amount: l.amount, reserved_by: YUSUF, reserved_at: at(-1, 7, 10), source_transaction_id: hd, source_transaction_type: 'handover_detail', source_header_id: hoY, source_header_type: 'handover', status: 'put_away' });
    line('put_away_details', paY, 'put_away', { put_away_id: paY, source_header_id: hoY, plotting_id: plot, warehouse_bin_inventory_id: inv, type: 'in', amount: l.amount, pallet_count: 1, moved_by: YUSUF }, -1, 7);
    applyStock(inv, 'in', l.amount, 1, at(-1, 7, 20));
  }
  // yesterday's day sheet, signed
  const lhY = header('production_group_usages', 'production_group_usage', { createdBy: MAYA, on: -1, hour: 7, signedBy: SARI, production_id: PRD, usage_date: day(-1) });
  const u1 = line('production_group_usage_details', lhY, 'production_group_usage', { production_group_usage_id: lhY, production_id: PRD, production_group_id: G_PGI, batch_id: COC_OLD, box_count: 2, amount: 50, unit_of_measurement_id: unit.kg, taken_by: JOKO, given_by: YUSUF }, -1, 8);
  line('production_group_wastes', lhY, 'production_group_usage', { production_group_usage_id: lhY, production_group_usage_detail_id: u1, amount: 1.5, unit_of_measurement_id: unit.kg, remarks: 'Tumpah saat penuangan', recorded_by: YUSUF }, -1, 12);
  line('production_group_usage_details', lhY, 'production_group_usage', { production_group_usage_id: lhY, production_id: PRD, production_group_id: G_SNG, batch_id: SGR_A, box_count: 2, amount: 100, unit_of_measurement_id: unit.kg, taken_by: RUDI, given_by: YUSUF }, -1, 14);

  // ------------------------------------------------------------------ open work for the demo
  // 1. a signed delivery note arriving today, not received yet (Warehouse Admin: "Terima")
  const COC_NEW = batch(I_COCOA, V_KKO, 'COC-2611', day(-10));
  const dnToday = header('delivery_notes', 'delivery_note', { createdBy: BUDI, on: -1, hour: 16, signedBy: RINA, delivery_number: 'KKO/SJ/1102', delivery_date: day(-1), from_organization_id: V_KKO, to_organization_id: SBY, vehicle_plate_number: 'P 9012 KK', estimated_arrival_date: day(0), service_name: 'CV Logistik Cepat' });
  line('delivery_note_details', dnToday, 'delivery_note', { delivery_note_id: dnToday, item_id: I_COCOA, batch_id: COC_NEW, amount: 20, unit_of_measurement_id: unit.box }, -1, 16);
  line('delivery_note_details', dnToday, 'delivery_note', { delivery_note_id: dnToday, item_id: I_MILK, batch_id: null, amount: 10, unit_of_measurement_id: unit.box }, -1, 16);

  // 2. a late delivery note (estimated two days ago)
  const dnLate = header('delivery_notes', 'delivery_note', { createdBy: BUDI, on: -4, hour: 10, signedBy: RINA, delivery_number: 'GMJ-2611-091', delivery_date: day(-4), from_organization_id: V_GLA, to_organization_id: SBY, vehicle_plate_number: 'AG 7710 GM', estimated_arrival_date: day(-2), service_name: 'Ekspedisi Gula Manis' });
  line('delivery_note_details', dnLate, 'delivery_note', { delivery_note_id: dnLate, item_id: I_SUGAR, batch_id: null, amount: 10, unit_of_measurement_id: unit.sak }, -4, 10);

  // 3. a draft delivery note waiting for the Logistic Supervisor's signature
  const dnDraft = header('delivery_notes', 'delivery_note', { createdBy: BUDI, on: 0, hour: 7, delivery_number: 'SSA-DO-2231', delivery_date: day(0), from_organization_id: V_SSU, to_organization_id: SBY, vehicle_plate_number: 'N 4411 SS', estimated_arrival_date: day(1), service_name: 'PT Susu Segar Abadi' });
  line('delivery_note_details', dnDraft, 'delivery_note', { delivery_note_id: dnDraft, item_id: I_MILK, batch_id: null, amount: 15, unit_of_measurement_id: unit.box }, 0, 7);

  // 4. a signed incoming that still has to be plotted (Warehouse Admin: "Plotting")
  const FLR_B = batch(I_FLOUR, V_TPG, 'FLR-2612', day(-5));
  const dnF = header('delivery_notes', 'delivery_note', { createdBy: BUDI, on: -2, hour: 9, signedBy: RINA, delivery_number: 'TPG-SJ-30588', delivery_date: day(-2), from_organization_id: V_TPG, to_organization_id: SBY, vehicle_plate_number: 'W 5520 TJ', estimated_arrival_date: day(-1), service_name: 'PT Tepung Jaya' });
  const dnFLine = line('delivery_note_details', dnF, 'delivery_note', { delivery_note_id: dnF, item_id: I_FLOUR, batch_id: FLR_B, amount: 40, unit_of_measurement_id: unit.sak }, -2, 9);
  const incF = header('incomings', 'incoming', { createdBy: BUDI, on: -1, hour: 13, signedBy: RINA, delivery_note_id: dnF, from_organization_id: V_TPG, to_organization_id: SBY, vehicle_plate_number: 'W 5520 TJ', driver_name: 'Darto', actual_arrival_date: day(-1), service_name: 'PT Tepung Jaya' });
  const incFAcc = line('incoming_details', incF, 'incoming', { incoming_id: incF, delivery_note_id: dnF, delivery_note_detail_id: dnFLine, batch_id: FLR_B, amount: 38, unit_of_measurement_id: unit.sak, base_amount: 950, acceptance: 'accepted' }, -1, 13);
  line('incoming_details', incF, 'incoming', { incoming_id: incF, delivery_note_id: dnF, delivery_note_detail_id: dnFLine, batch_id: FLR_B, amount: 2, unit_of_measurement_id: unit.sak, base_amount: 50, acceptance: 'rejected', reject_reason: 'Sak sobek, tepung tumpah' }, -1, 13);
  line('weighings', incF, 'incoming', { incoming_id: incF, incoming_detail_id: incFAcc, box_count: 38, written_net_weight: 950, written_gross_weight: 962, actual_packaging_weight: 12, actual_gross_weight: 958.5, weight_unit_of_measurement_id: unit.kg, moisture_content: 12.5, weighed_by: DEWI }, -1, 13);

  // 5. a signed production order for tomorrow, waiting for allocation
  const poT = header('production_orders', 'production_order', { createdBy: MAYA, on: 0, hour: 7, signedBy: SARI, request_status: 'open', production_id: PRD, production_date: day(1), required_at: at(0, 18) });
  line('request_details', poT, 'production_order', { request_id: poT, item_id: I_COCOA, batch_id: null, amount: 8, unit_of_measurement_id: unit.box, base_amount: 200, remarks: 'Untuk batch adonan pagi' }, 0, 7);
  line('request_details', poT, 'production_order', { request_id: poT, item_id: I_SUGAR, batch_id: null, amount: 300, unit_of_measurement_id: unit.kg, base_amount: 300 }, 0, 7);
  line('request_details', poT, 'production_order', { request_id: poT, item_id: I_CARTON, batch_id: null, amount: 500, unit_of_measurement_id: unit.pcs, base_amount: 500 }, 0, 7);

  // 6. a draft internal transfer, waiting for the supervisor
  const itD = header('internal_transfers', 'internal_transfer', { createdBy: BUDI, on: 0, hour: 9, request_status: 'open', from_warehouse_id: WH_UTM, to_warehouse_id: WH_UT2, remarks: 'Kosongkan A-01-2 untuk perawatan rak' });
  line('request_details', itD, 'internal_transfer', { request_id: itD, item_id: I_COCOA, batch_id: COC_A, amount: 200, unit_of_measurement_id: unit.kg, base_amount: 200 }, 0, 9);

  // 7. today's day sheet, open, with a usage and a reject
  const lhT = header('production_group_usages', 'production_group_usage', { createdBy: MAYA, on: 0, hour: 6, production_id: PRD, usage_date: day(0) });
  const uT = line('production_group_usage_details', lhT, 'production_group_usage', { production_group_usage_id: lhT, production_id: PRD, production_group_id: G_PGI, batch_id: COC_OLD, box_count: 1, amount: 25, unit_of_measurement_id: unit.kg, taken_by: WATI, given_by: YUSUF, remarks: null }, 0, 7);
  line('production_group_rejects', lhT, 'production_group_usage', { production_group_usage_id: lhT, production_group_usage_detail_id: uT, amount: 2, unit_of_measurement_id: unit.kg, remarks: 'Menggumpal karena lembap', recorded_by: YUSUF }, 0, 9);

  // a batch put on hold by QC
  const MLK_HOLD = batch(I_MILK, V_SSU, 'MLK-2609', day(-80), 'on_hold');
  receive(V_SSU, 'SSA-DO-2150', -25, [{ itemId: I_MILK, batchId: MLK_HOLD, unit: 'kg', amount: 100 }], [{ line: 0, bin: 'A-03-2', amount: 100, pallets: 1 }]);

  // ------------------------------------------------------------------ a few log lines
  const log = (actor: Id, action: string, entity: string, entityId: Id | null, description: string, on: number, hour: number) =>
    ins('activity_logs', { actor_user_id: actor, location_id: SBY, action, entity_type: entity, entity_id: entityId, description, outcome: 'success', source: 'application', created_at: at(on, hour) });
  log(BUDI, 'document.create', 'delivery_note', dnToday, 'Membuat surat jalan KKO/SJ/1102', -1, 16);
  log(RINA, 'document.sign', 'delivery_note', dnToday, 'Menandatangani surat jalan KKO/SJ/1102', -1, 17);
  log(MAYA, 'document.create', 'production_order', poT, 'Membuat production order untuk besok', 0, 7);
  log(SARI, 'document.sign', 'production_order', poT, 'Menandatangani production order', 0, 7);
  log(ADMIN, 'session.login', 'user', ADMIN, 'Masuk ke WISBAR', 0, 6);
  void DEWI; void BAYU; void LINA; void T_ADD;
}

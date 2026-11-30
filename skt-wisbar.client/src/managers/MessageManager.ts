// Turns message codes into Bahasa Indonesia. Specific codes come first; otherwise the code is read as
// "<Entity>.<Field>.<Problem>" and a sentence is built from the field and problem names.

const MESSAGES: Record<string, string> = {
  // session and sign-in
  'Session.NotSignedIn': 'Sesi berakhir. Silakan masuk lagi.',
  'Authentication.InvalidCredentials': 'Username atau password salah.',
  'Authentication.WrongPassword': 'Username atau password salah.',
  'Authentication.AccountLocked': 'Akun terkunci karena terlalu banyak percobaan gagal. Coba lagi nanti.',
  'Authentication.AccountInactive': 'Akun tidak aktif atau ditangguhkan.',
  'Authentication.NoLocation': 'Akun ini belum punya jobdesk di lokasi mana pun.',
  'Permission.Denied': 'Anda tidak punya izin untuk tindakan ini.',
  'Server.UnhandledError': 'Terjadi kesalahan. Coba lagi.',
  'Network.Error': 'Tidak dapat menghubungi server.',
  'Api.RouteNotFound': 'Alamat API tidak dikenal.',

  // database (what MySQL refuses)
  'Database.Duplicate': 'Data yang sama sudah ada (melanggar aturan unik).',
  'Database.NotNull': 'Ada kolom wajib yang kosong.',
  'Database.InvalidEnum': 'Nilai pilihan tidak valid.',
  'Database.NotFound': 'Data tidak ditemukan.',

  // documents and signing
  'Document.NotDraft': 'Dokumen sudah ditandatangani atau dibatalkan, tidak bisa diubah.',
  'Document.NotFound': 'Dokumen tidak ditemukan.',
  'Document.Deleted': 'Dokumen sudah dihapus.',
  'Document.NoSequence': 'Penomoran dokumen untuk jenis ini belum diatur.',
  'Document.NoLines': 'Dokumen belum punya baris.',
  'Signing.NotSupervisor': 'Hanya atasan pembuat dokumen yang boleh menandatangani atau menolak.',
  'Signing.CreatorHasNoSupervisor': 'Pembuat dokumen belum punya atasan, jadi tidak ada yang bisa menandatangani.',
  'Signing.OwnDocument': 'Anda tidak bisa menandatangani dokumen buatan sendiri.',
  'Signing.AlreadySigned': 'Dokumen sudah ditandatangani.',
  'SignOff.Remarks.RequiredWhenRejected': 'Penolakan wajib disertai catatan.',
  'Signing.DeleteSigned': 'Dokumen yang sudah ditandatangani tidak bisa dihapus. Gunakan stock reversal untuk dokumen stok.',

  // delivery note
  'DeliveryNote.Organizations.Same': 'Pengirim dan penerima harus organisasi yang berbeda.',
  'DeliveryNote.Batch.WrongItem': 'Batch pada baris bukan milik item tersebut.',
  'DeliveryNote.NotSigned': 'Surat jalan harus ditandatangani dulu.',

  // incoming
  'Incoming.DeliveryNote.AlreadyReceived': 'Surat jalan ini sudah punya incoming yang aktif.',
  'Incoming.Organizations.Same': 'Pengirim dan penerima sebenarnya harus berbeda.',
  'Incoming.Scan.UnknownItem': 'Item pada label tidak dikenal.',
  'Incoming.Scan.ItemNeeded': 'Batch ini tidak ada di surat jalan: scan label lengkap (item|batch|…).',
  'Incoming.Scan.DuplicateBox': 'Box ini sudah di-scan di dokumen ini.',
  'Incoming.Scan.BatchRejected': 'Batch ini berstatus rejected dan tidak bisa diterima.',
  'IncomingDetail.RejectReason.Required': 'Alasan reject wajib diisi untuk baris yang ditolak.',
  'IncomingDetail.RejectReason.OnlyWhenRejected': 'Alasan reject hanya untuk baris yang ditolak.',
  'Incoming.Weighing.Missing': 'Masih ada baris yang wajib ditimbang.',
  'Weighing.GrossWeight.BelowPackaging': 'Berat kotor harus minimal sama dengan berat kemasan.',
  'Weighing.WrittenGross.BelowNet': 'Berat kotor tertulis harus minimal sama dengan berat bersih tertulis.',
  'Weighing.MoistureContent.OutOfRange': 'Kadar air harus antara 0 dan 100%.',
  'Unit.NoConversion': 'Satuan ini tidak punya konversi ke satuan dasar item.',

  // plotting and put away
  'Plotting.Source.NotSigned': 'Dokumen sumber harus ditandatangani dulu.',
  'Plotting.Amount.MoreThanOpen': 'Jumlah melebihi sisa yang belum di-plot.',
  'Plotting.Bin.Inactive': 'Bin tidak aktif.',
  'Plotting.Bin.NoRoom': 'Ruang bin tidak cukup untuk item ini.',
  'Plotting.Bin.WrongWarehouse': 'Bin ini bukan di gudang tujuan.',
  'Plotting.CancelReason.ExactlyWhenCancelled': 'Alasan pembatalan wajib diisi saat plotting dibatalkan.',
  'Plotting.NotPlanned': 'Plotting ini sudah tidak berstatus planned.',
  'PutAway.AlreadyActive': 'Sumber ini sudah punya put away yang aktif.',
  'PutAway.Scan.WrongBin': 'Bin yang di-scan bukan bin hasil plotting.',
  'PutAway.Scan.WrongItem': 'Label yang di-scan bukan batch hasil plotting.',
  'PutAway.Amount.MoreThanPlanned': 'Jumlah melebihi rencana plotting.',
  'PutAway.OpenPlottings': 'Masih ada plotting yang belum di-put away.',
  'PutAway.SourceNotFullyPlotted': 'Masih ada jumlah sumber yang belum di-plot.',

  // requests
  'Request.NotOpen': 'Permintaan tidak sedang terbuka.',
  'Request.Item.NotOrderable': 'Item ini tidak boleh dipesan oleh jobdesk Anda.',
  'Request.Warehouses.OtherLocation': 'Gudang harus di lokasi dokumen.',
  'RequestDetail.BatchId.Required': 'Baris wajib memakai batch.',
  'RequestDetail.BatchId.NotOnProductionOrder': 'Production order hanya meminta item, tanpa batch.',
  'InternalTransfer.Warehouses.Same': 'Gudang asal dan tujuan harus berbeda.',
  'ProductionReject.Warehouses.Same': 'Gudang asal dan tujuan harus berbeda.',
  'ProductionReturn.AlreadyActive': 'Production return untuk produksi dan hari ini sudah ada.',
  'Request.CannotCancel': 'Permintaan tidak bisa dibatalkan pada tahap ini.',
  'Allocation.Amount.MoreThanAvailable': 'Jumlah melebihi stok yang tersedia di bin.',
  'Allocation.Amount.MoreThanOpen': 'Jumlah melebihi sisa baris permintaan.',
  'Allocation.Batch.NotReleased': 'Batch tidak berstatus released, jadi tidak bisa dialokasikan.',
  'Allocation.NotReserved': 'Alokasi ini sudah tidak berstatus reserved.',
  'Picking.Scan.WrongBin': 'Bin yang di-scan bukan bin alokasi.',
  'Picking.Scan.WrongItem': 'Label yang di-scan bukan batch alokasi.',
  'Picking.Amount.MoreThanAllocated': 'Jumlah melebihi alokasi.',
  'Picking.AlreadyHandedOver': 'Picking ini sudah punya handover yang aktif.',
  'Handover.ReceivedBy.SameAsHandedBy': 'Pemberi dan penerima harus orang yang berbeda.',
  'Handover.Outbound.NoReceiverUser': 'Outbound diterima sopir, bukan user gudang.',
  'Handover.NotOutbound.NoDriver': 'Hanya outbound yang memakai nama sopir dan surat jalan.',
  'Handover.Amount.MoreThanPicked': 'Jumlah serah terima melebihi jumlah picking.',
  'Handover.Picking.NotSigned': 'Picking harus ditandatangani dulu.',
  'Stock.NegativeStock': 'Stok tidak boleh menjadi negatif.',
  'Stock.PalletsWithoutStock': 'Pallet tidak boleh lebih dari 0 saat stok 0.',

  // production
  'DaySheet.AlreadyOpen': 'Lembar harian untuk produksi dan hari ini sudah ada.',
  'DaySheet.Member.NotInGroup': 'Pengambil bukan anggota grup pada tanggal ini.',
  'DaySheet.Group.OtherProduction': 'Grup bukan milik produksi lembar harian ini.',
  'DaySheet.Part.MoreThanUsage': 'Jumlah reject, waste dan retur melebihi jumlah pemakaian.',
  'DaySheet.Batch.NotInStaging': 'Batch ini tidak ada di gudang staging produksi.',

  // movements
  'StockMovement.TargetBin.SameAsSource': 'Bin tujuan harus berbeda dari bin asal.',
  'StockMovement.TargetBin.OtherWarehouse': 'Bin tujuan harus di gudang yang sama.',
  'StockMovement.Scan.WrongBin': 'Bin yang di-scan tidak sesuai.',
  'ItemReclassification.Bin.Different': 'Baris OUT dan IN harus di bin yang sama.',
  'ItemReclassification.SameBatch': 'Batch baru harus berbeda dari batch lama.',
  'ItemReclassification.AlreadyHasLines': 'Reklasifikasi hanya punya satu pasang baris OUT dan IN.',
  'StockReversal.NotStockDocument': 'Hanya dokumen stok yang ditandatangani yang bisa di-reverse.',
  'StockReversal.CannotReverseReversal': 'Stock reversal tidak bisa di-reverse.',
  'StockReversal.AlreadyActive': 'Dokumen ini sudah punya stock reversal yang aktif.',
  'StockReversal.HasActiveHandover': 'Picking ini sudah punya handover. Hapus draft handover dulu.',
  'StockReversal.Incomplete': 'Setiap baris asli harus punya baris kebalikannya.',
};

const FIELDS: Record<string, string> = {
  Username: 'Username', Email: 'E-mail', Status: 'Status', Role: 'Peran', EmployeeNumber: 'Nomor karyawan', FirstName: 'Nama depan',
  Code: 'Kode', Name: 'Nama', Type: 'Tipe', TimeZone: 'Zona waktu', LocationId: 'Lokasi', LocationAreaId: 'Area lokasi',
  ValidFrom: 'Berlaku dari', ValidUntil: 'Berlaku sampai', BrandId: 'Brand', ItemTypeId: 'Tipe item', ItemId: 'Item',
  UnitOfMeasurementId: 'Satuan', DefaultUnitOfMeasurementId: 'Satuan default', FactorToBase: 'Faktor konversi', DaysToExpiry: 'Umur simpan',
  DefaultDaysToExpiry: 'Umur simpan default', FaCode: 'Kode FA', BatchCode: 'Kode batch', BatchId: 'Batch', ExpiryDate: 'Tanggal kedaluwarsa',
  OriginOrganizationId: 'Asal', QualityStatus: 'Status kualitas', WarehouseId: 'Gudang', WarehouseBinId: 'Bin', SortSequence: 'Urutan isi',
  MaximumPalletAmount: 'Kapasitas pallet', MaximumAmount: 'Jumlah maksimum', ProductionId: 'Produksi', ProductionGroupId: 'Grup produksi',
  EmployeeId: 'Karyawan', JobdeskId: 'Jobdesk', PermissionId: 'Permission', PermissionCode: 'Kode permission', StorageType: 'Tipe penyimpanan',
  DeliveryNumber: 'Nomor surat jalan', DeliveryDate: 'Tanggal surat jalan', FromOrganizationId: 'Pengirim', ToOrganizationId: 'Penerima',
  VehiclePlateNumber: 'Plat kendaraan', EstimatedArrivalDate: 'Perkiraan tiba', ServiceName: 'Jasa pengiriman', ActualArrivalDate: 'Tanggal tiba',
  DeliveryNoteId: 'Surat jalan', Amount: 'Jumlah', Acceptance: 'Kondisi', RejectReason: 'Alasan reject', BoxCount: 'Jumlah box',
  WrittenNetWeight: 'Berat bersih tertulis', ActualPackagingWeight: 'Berat kemasan', MoistureContent: 'Kadar air', IncomingDetailId: 'Baris incoming',
  ProductionDate: 'Tanggal produksi', FromWarehouseId: 'Gudang asal', ToWarehouseId: 'Gudang tujuan', RequestId: 'Permintaan', PickingId: 'Picking',
  HandedBy: 'Pemberi', ReceivedBy: 'Penerima', ReceiverName: 'Nama sopir', PickingDetailId: 'Baris picking', WarehouseBinInventoryId: 'Stok bin',
  PalletCount: 'Jumlah pallet', MovedBy: 'Dipindahkan oleh', ReservedBy: 'Dicadangkan oleh', AllocationId: 'Alokasi', PlottingId: 'Plotting',
  UsageDate: 'Tanggal', TakenBy: 'Diambil oleh', GivenBy: 'Diberikan oleh', ProductionGroupUsageDetailId: 'Baris pemakaian', Remarks: 'Catatan',
  ReversedTransactionHeaderId: 'Dokumen yang di-reverse', Password: 'Password', Reason: 'Alasan', Date: 'Tanggal', Quantity: 'Jumlah',
};

const ENTITIES: Record<string, string> = {
  User: 'User', Employee: 'Karyawan', Item: 'Item', Batch: 'Batch', Brand: 'Brand', ItemType: 'Tipe item', Warehouse: 'Gudang', WarehouseBin: 'Bin',
  DeliveryNote: 'Surat jalan', Incoming: 'Incoming', PutAway: 'Put away', Picking: 'Picking', Handover: 'Handover', Request: 'Permintaan',
  Location: 'Lokasi', Vendor: 'Vendor', Organization: 'Organisasi', UnitOfMeasurement: 'Satuan', Production: 'Produksi', Plotting: 'Plotting',
  Allocation: 'Alokasi', ProductionGroupUsage: 'Lembar harian', StockReversal: 'Stock reversal', ItemReclassification: 'Reklasifikasi item',
  StockMovement: 'Pindah bin', WarehouseBinInventory: 'Stok bin', TransactionHeader: 'Dokumen',
};

const PROBLEMS: Record<string, (f: string) => string> = {
  Required: f => `${f} wajib diisi.`,
  TooShort: f => `${f} terlalu pendek.`,
  TooLong: f => `${f} terlalu panjang.`,
  InvalidId: f => `${f} belum dipilih atau tidak valid.`,
  MustBePositive: f => `${f} harus lebih dari 0.`,
  Negative: f => `${f} tidak boleh negatif.`,
  OutOfRange: f => `${f} di luar rentang yang diizinkan.`,
  InvalidValue: f => `${f} tidak valid.`,
  InvalidDate: f => `${f} bukan tanggal yang valid.`,
  InvalidOrder: f => `${f} tidak boleh sebelum tanggal awalnya.`,
  InvalidFormat: f => `Format ${f.toLowerCase()} tidak valid.`,
  InvalidNumber: f => `${f} harus berupa angka.`,
  Self: f => `${f} tidak boleh diri sendiri.`,
};

export const MessageManager = {
  text(code: string): string {
    if (MESSAGES[code]) return MESSAGES[code];
    const parts = code.split('.');
    if (parts.length === 2 && parts[1] === 'NotFound') return `${ENTITIES[parts[0]] ?? parts[0]} tidak ditemukan.`;
    if (parts.length >= 3) {
      const problem = PROBLEMS[parts[parts.length - 1]];
      const field = FIELDS[parts[parts.length - 2]] ?? parts[parts.length - 2];
      if (problem) return problem(field);
    }
    return 'Terjadi kesalahan. Coba lagi.';
  },

  /** For a message code that came with a list of codes (validation), every message. */
  all(codes: string[]): string[] {
    return [...new Set(codes.map(c => MessageManager.text(c)))];
  },
};

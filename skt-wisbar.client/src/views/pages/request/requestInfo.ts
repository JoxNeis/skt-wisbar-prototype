import type { RequestType } from '@/models/enums';

export const REQUEST_INFO: Record<RequestType, { title: string; subtitle: string; batchLines: boolean }> = {
  production_order: {
    title: 'Production order', batchLines: false,
    subtitle: 'Permintaan material untuk satu hari produksi: dari gudang utama ke gudang staging produksi. Gudang memilih batch (FEFO lalu FIFO).',
  },
  production_return: {
    title: 'Production return', batchLines: true,
    subtitle: 'Sisa material di staging pada akhir hari dikembalikan ke bin retur produksi. Satu production return aktif per produksi per hari.',
  },
  production_reject: {
    title: 'Production reject', batchLines: true,
    subtitle: 'Material yang ditolak produksi dipindahkan dari gudang produksi (staging atau retur) ke gudang karantina.',
  },
  internal_transfer: {
    title: 'Internal transfer', batchLines: true,
    subtitle: 'Memindahkan batch antar gudang di lokasi yang sama: alokasi, picking, handover, lalu plotting dan put away di gudang tujuan.',
  },
  outbound: {
    title: 'Outbound', batchLines: true,
    subtitle: 'Barang keluar ke organisasi lain. Berakhir di handover ke sopir dengan surat jalan dari kita.',
  },
};

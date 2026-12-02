import type { IconName } from './icons';

/** The seven status hues of the design system. */
export type Hue = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'signed' | 'teal';

export interface StatusLook { hue: Hue; icon: IconName; label: string; strike?: boolean }

/** Every status value gets exactly one tag: colour + icon + word. Keys are `<kind>.<value>`. */
export const STATUS: Record<string, StatusLook> = {
  'document.unsigned': { hue: 'warning', icon: 'edit_note', label: 'Draft' },
  'document.signed': { hue: 'signed', icon: 'lock', label: 'Ditandatangani' },
  'document.reversed': { hue: 'danger', icon: 'undo', label: 'Di-reverse' },
  'document.deleted': { hue: 'neutral', icon: 'delete', label: 'Dihapus', strike: true },

  'request.open': { hue: 'neutral', icon: 'radio_button_unchecked', label: 'Terbuka' },
  'request.in_progress': { hue: 'info', icon: 'progress_activity', label: 'Diproses' },
  'request.completed': { hue: 'success', icon: 'check_circle', label: 'Selesai' },
  'request.cancelled': { hue: 'neutral', icon: 'cancel', label: 'Dibatalkan', strike: true },

  'allocation.reserved': { hue: 'info', icon: 'bookmark', label: 'Dicadangkan' },
  'allocation.picked': { hue: 'success', icon: 'inventory', label: 'Sudah di-pick' },
  'allocation.released': { hue: 'neutral', icon: 'bookmark_remove', label: 'Dilepas' },

  'plotting.planned': { hue: 'info', icon: 'pending_actions', label: 'Direncanakan' },
  'plotting.put_away': { hue: 'success', icon: 'check', label: 'Sudah put away' },
  'plotting.cancelled': { hue: 'neutral', icon: 'cancel', label: 'Dibatalkan', strike: true },

  'signoff.signed': { hue: 'success', icon: 'verified', label: 'Ditandatangani' },
  'signoff.rejected': { hue: 'danger', icon: 'gpp_bad', label: 'Ditolak' },

  'acceptance.accepted': { hue: 'success', icon: 'check', label: 'Diterima' },
  'acceptance.rejected': { hue: 'danger', icon: 'do_not_disturb_on', label: 'Ditolak' },

  'quality.released': { hue: 'success', icon: 'verified', label: 'Released' },
  'quality.on_hold': { hue: 'warning', icon: 'hourglass_top', label: 'On hold' },
  'quality.rejected': { hue: 'danger', icon: 'block', label: 'Rejected' },

  'quantity.equal': { hue: 'success', icon: 'check', label: 'Sesuai' },
  'quantity.short': { hue: 'danger', icon: 'arrow_downward', label: 'Kurang' },
  'quantity.over': { hue: 'warning', icon: 'arrow_upward', label: 'Lebih' },

  'expiry.ok': { hue: 'success', icon: 'check', label: 'Aman' },
  'expiry.near': { hue: 'warning', icon: 'schedule', label: 'Hampir kedaluwarsa' },
  'expiry.expired': { hue: 'danger', icon: 'event_busy', label: 'Kedaluwarsa' },

  'dn.draft': { hue: 'warning', icon: 'edit_note', label: 'Draft' },
  'dn.expected': { hue: 'info', icon: 'local_shipping', label: 'Dijadwalkan' },
  'dn.late': { hue: 'danger', icon: 'schedule', label: 'Terlambat' },
  'dn.receiving': { hue: 'warning', icon: 'move_to_inbox', label: 'Sedang diterima' },
  'dn.received': { hue: 'success', icon: 'check_circle', label: 'Diterima' },
  'dn.outgoing': { hue: 'teal', icon: 'outbox', label: 'Akan dikirim' },
  'dn.shipped': { hue: 'teal', icon: 'local_shipping', label: 'Dikirim' },

  'plotstate.not_signed': { hue: 'neutral', icon: 'schedule', label: 'Menunggu tanda tangan' },
  'plotstate.to_plot': { hue: 'warning', icon: 'pending_actions', label: 'Perlu plotting' },
  'plotstate.partly': { hue: 'info', icon: 'progress_activity', label: 'Sebagian di-plot' },
  'plotstate.plotted': { hue: 'success', icon: 'check', label: 'Sudah di-plot' },

  'putaway.none': { hue: 'neutral', icon: 'radio_button_unchecked', label: 'Belum mulai' },
  'putaway.unsigned': { hue: 'warning', icon: 'edit_note', label: 'Berjalan' },
  'putaway.signed': { hue: 'signed', icon: 'lock', label: 'Ditandatangani' },

  'bin.storage': { hue: 'info', icon: 'shelves', label: 'Storage' },
  'bin.staging': { hue: 'teal', icon: 'warehouse', label: 'Staging' },
  'bin.buffer': { hue: 'neutral', icon: 'pallet', label: 'Buffer' },
  'bin.quarantine': { hue: 'danger', icon: 'block', label: 'Karantina' },

  'warehouse.main': { hue: 'info', icon: 'warehouse', label: 'Gudang utama' },
  'warehouse.production': { hue: 'teal', icon: 'factory', label: 'Gudang produksi' },
  'warehouse.quarantine': { hue: 'danger', icon: 'block', label: 'Karantina' },

  'active.true': { hue: 'success', icon: 'check', label: 'Aktif' },
  'active.false': { hue: 'neutral', icon: 'block', label: 'Nonaktif' },

  'user.active': { hue: 'success', icon: 'person', label: 'Aktif' },
  'user.inactive': { hue: 'neutral', icon: 'person_off', label: 'Nonaktif' },
  'user.suspended': { hue: 'danger', icon: 'block', label: 'Ditangguhkan' },

  'outcome.success': { hue: 'success', icon: 'check', label: 'Berhasil' },
  'outcome.failure': { hue: 'danger', icon: 'error', label: 'Gagal' },
  'outcome.denied': { hue: 'warning', icon: 'block', label: 'Ditolak' },

  'login.success': { hue: 'success', icon: 'check', label: 'Berhasil' },
  'login.invalid_credentials': { hue: 'danger', icon: 'error', label: 'User tidak dikenal' },
  'login.wrong_password': { hue: 'danger', icon: 'key', label: 'Password salah' },
  'login.account_locked': { hue: 'warning', icon: 'lock_clock', label: 'Akun terkunci' },
  'login.account_inactive': { hue: 'neutral', icon: 'person_off', label: 'Akun nonaktif' },

  'severity.debug': { hue: 'neutral', icon: 'bug_report', label: 'Debug' },
  'severity.info': { hue: 'info', icon: 'info', label: 'Info' },
  'severity.warning': { hue: 'warning', icon: 'warning', label: 'Peringatan' },
  'severity.error': { hue: 'danger', icon: 'error', label: 'Error' },
  'severity.critical': { hue: 'danger', icon: 'dangerous', label: 'Kritis' },

  'movement.in': { hue: 'success', icon: 'south', label: 'Masuk' },
  'movement.out': { hue: 'warning', icon: 'north', label: 'Keluar' },
};

export function statusLook(kind: string, value: string | boolean | null | undefined): StatusLook {
  return STATUS[`${kind}.${String(value)}`] ?? { hue: 'neutral', icon: 'info', label: String(value ?? '—') };
}

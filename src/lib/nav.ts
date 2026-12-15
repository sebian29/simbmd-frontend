import type { IconName } from '$lib/components/icons'
import type { UserRole } from '$lib/types'

export interface NavItem {
  label: string
  path: string
  icon: IconName
  description?: string
  /** Batasi menu ke peran tertentu. Kosong berarti semua peran. */
  roles?: UserRole[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    label: 'Ikhtisar',
    items: [
      { label: 'Dashboard', path: '/', icon: 'dashboard', description: 'Ringkasan pengelolaan BMD' },
    ],
  },
  {
    label: 'Pengelolaan BMD',
    items: [
      { label: 'Data Aset', path: '/aset', icon: 'box', description: 'Daftar barang milik daerah' },
      { label: 'Alur Kerja', path: '/alur-kerja', icon: 'activity', description: 'Inbox verifikasi & persetujuan' },
      { label: 'Perencanaan', path: '/perencanaan', icon: 'clipboard', description: 'RKBMD' },
      { label: 'Pengadaan', path: '/pengadaan', icon: 'cart', description: 'Realisasi pengadaan' },
      { label: 'Pemanfaatan', path: '/pemanfaatan', icon: 'handshake', description: 'Sewa, pinjam pakai, KSP' },
      { label: 'Pemeliharaan', path: '/pemeliharaan', icon: 'wrench', description: 'Pemeliharaan aset' },
      { label: 'Penghapusan', path: '/penghapusan', icon: 'trash', description: 'Penghapusan & pemusnahan' },
    ],
  },
  {
    label: 'Penatausahaan',
    items: [
      { label: 'KIR & Opname', path: '/penatausahaan', icon: 'archive', description: 'Kartu inventaris ruangan & sensus' },
      { label: 'Mutasi Barang', path: '/mutasi', icon: 'activity', description: 'Perpindahan antar SKPD dan ruangan' },
      { label: 'Reklasifikasi', path: '/reklasifikasi', icon: 'sliders', description: 'Perpindahan penggolongan barang' },
    ],
  },
  {
    label: 'Pelaporan',
    items: [
      { label: 'Laporan BMD', path: '/laporan', icon: 'file', description: 'Laporan resmi Permendagri 47/2021' },
      { label: 'Label Aset', path: '/label-aset', icon: 'printer', description: 'Stiker QR untuk fisik barang' },
    ],
  },
  {
    label: 'Referensi',
    items: [
      { label: 'Master Data', path: '/master', icon: 'database', description: 'SKPD, lokasi, sumber dana' },
      { label: 'Komptabilitas', path: '/komptabilitas', icon: 'sliders', description: 'Ambang, aturan klasifikasi, dan matriks pemeliharaan' },
    ],
  },
  {
    label: 'Sistem',
    items: [
      { label: 'Pengguna & Peran', path: '/pengguna', icon: 'users', description: 'Manajemen akses', roles: ['SUPER_ADMIN', 'ADMIN_BMD'] },
      { label: 'Pengaturan', path: '/pengaturan', icon: 'settings', description: 'Konfigurasi aplikasi & API' },
      { label: 'Bantuan', path: '/bantuan', icon: 'info', description: 'Tutorial, tanya jawab, dan versi' },
    ],
  },
]

/** Cari metadata menu berdasarkan path (untuk breadcrumb/judul). */
export function findNavItem(path: string): { group: string; item: NavItem } | null {
  for (const group of navGroups) {
    for (const item of group.items) {
      if (item.path === path || (item.path !== '/' && path.startsWith(item.path))) {
        return { group: group.label, item }
      }
    }
  }
  return null
}

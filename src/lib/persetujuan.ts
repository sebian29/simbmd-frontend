/**
 * Jenjang persetujuan pengajuan (dipakai reklasifikasi).
 * Fungsi murni agar bisa diuji dan dipakai bersama oleh UI dan mock API.
 * Backend wajib menegakkan aturan yang sama.
 */
import type { PersetujuanAksi, PersetujuanRiwayat, PersetujuanStatus, UserRole } from './types'

const PERAN: Record<Exclude<PersetujuanAksi, 'TOLAK'>, UserRole[]> = {
  AJUKAN: ['PENGURUS_BARANG', 'SUPER_ADMIN'],
  VERIFIKASI: ['ADMIN_BMD', 'SUPER_ADMIN'],
  SETUJUI: ['KEPALA_SKPD', 'SUPER_ADMIN'],
}

/** Peran yang hanya boleh bertindak pada SKPD-nya sendiri. */
const TERIKAT_SKPD: UserRole[] = ['PENGURUS_BARANG', 'KEPALA_SKPD']

export interface Pelaku {
  id: string
  role: UserRole
  skpdNama?: string
}

interface Pengajuan {
  status: PersetujuanStatus
  riwayat: PersetujuanRiwayat[]
}

export const pengajuanBerjalan = (item: Pick<Pengajuan, 'status'>): boolean =>
  item.status === 'DIAJUKAN' || item.status === 'DIVERIFIKASI'

export function aksiPersetujuan(
  pelaku: Pelaku | null | undefined,
  skpdNama: string,
  pengajuan?: Pengajuan,
): PersetujuanAksi[] {
  if (!pelaku) return []
  if (TERIKAT_SKPD.includes(pelaku.role) && pelaku.skpdNama !== skpdNama) return []

  if (!pengajuan || !pengajuanBerjalan(pengajuan)) {
    return PERAN.AJUKAN.includes(pelaku.role) ? ['AJUKAN'] : []
  }
  const tahap = pengajuan.status === 'DIAJUKAN' ? 'VERIFIKASI' : 'SETUJUI'
  if (!PERAN[tahap].includes(pelaku.role)) return []
  // Satu orang hanya boleh bertindak pada satu jenjang.
  if (pengajuan.riwayat.some((r) => r.userId === pelaku.id)) return []
  return [tahap, 'TOLAK']
}

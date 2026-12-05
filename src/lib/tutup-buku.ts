/**
 * Aturan tutup buku tahunan per SKPD.
 * Fungsi murni agar bisa diuji dan dipakai bersama oleh UI dan mock API.
 * Backend wajib menegakkan aturan yang sama.
 */
import type {
  Asset,
  PosAset,
  TutupBuku,
  TutupBukuAksi,
  TutupBukuRingkasan,
  UserRole,
} from './types'
import { posAset } from './reklasifikasi.ts'

export const TAHAP_TUTUP_BUKU: { aksi: TutupBukuAksi; label: string; peran: string }[] = [
  { aksi: 'AJUKAN', label: 'Pengajuan', peran: 'Pengurus Barang' },
  { aksi: 'VERIFIKASI', label: 'Verifikasi', peran: 'Admin BMD' },
  { aksi: 'SETUJUI', label: 'Persetujuan akhir', peran: 'Kepala SKPD' },
]

const PERAN: Record<Exclude<TutupBukuAksi, 'TOLAK'>, UserRole[]> = {
  AJUKAN: ['PENGURUS_BARANG', 'SUPER_ADMIN'],
  VERIFIKASI: ['ADMIN_BMD', 'SUPER_ADMIN'],
  SETUJUI: ['KEPALA_SKPD', 'SUPER_ADMIN'],
}

/** Peran yang hanya boleh bertindak pada SKPD-nya sendiri. */
const TERIKAT_SKPD: UserRole[] = ['PENGURUS_BARANG', 'KEPALA_SKPD']

export interface PelakuTutupBuku {
  id: string
  role: UserRole
  skpdNama?: string
}

export const pengajuanBerjalan = (item: Pick<TutupBuku, 'status'>): boolean =>
  item.status === 'DIAJUKAN' || item.status === 'DIVERIFIKASI'

export function aksiTutupBuku(
  pelaku: PelakuTutupBuku | null | undefined,
  skpdNama: string,
  pengajuan?: Pick<TutupBuku, 'status' | 'riwayat'>,
): TutupBukuAksi[] {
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

export function ringkasanTutupBuku(
  assets: Asset[],
  skpdId: string,
  tahun: number,
): TutupBukuRingkasan {
  const tercatat = assets.filter(
    (a) =>
      a.skpdId === skpdId &&
      a.status !== 'DIHAPUSKAN' &&
      a.status !== 'DIMUSNAHKAN' &&
      new Date(a.tanggalPerolehan).getFullYear() <= tahun,
  )
  const perKib = new Map<PosAset, { kib: PosAset; jumlah: number; nilai: number }>()
  for (const a of tercatat) {
    const pos = posAset(a)
    const baris = perKib.get(pos) ?? { kib: pos, jumlah: 0, nilai: 0 }
    baris.jumlah += 1
    baris.nilai += a.nilaiPerolehan
    perKib.set(pos, baris)
  }
  const jumlahkan = (ambil: (a: Asset) => number) => tercatat.reduce((t, a) => t + ambil(a), 0)
  return {
    jumlahAset: tercatat.length,
    totalNilaiPerolehan: jumlahkan((a) => a.nilaiPerolehan),
    totalAkumulasiPenyusutan: jumlahkan((a) => a.akumulasiPenyusutan),
    totalNilaiBuku: jumlahkan((a) => a.nilaiBuku),
    perKib: [...perKib.values()].sort((a, b) => a.kib.localeCompare(b.kib)),
  }
}

export const posisiBerubah = (a: TutupBukuRingkasan, b: TutupBukuRingkasan): boolean =>
  a.jumlahAset !== b.jumlahAset || a.totalNilaiPerolehan !== b.totalNilaiPerolehan

export const tahunTerakhirDitutup = (daftar: TutupBuku[], skpdId: string): number | undefined => {
  const tahun = daftar.filter((t) => t.skpdId === skpdId && t.status === 'SELESAI').map((t) => t.tahun)
  return tahun.length ? Math.max(...tahun) : undefined
}

export const periodeTerkunci = (daftar: TutupBuku[], skpdId: string, tahun: number): boolean => {
  const terakhir = tahunTerakhirDitutup(daftar, skpdId)
  return terakhir !== undefined && tahun <= terakhir
}

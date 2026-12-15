/**
 * Aturan mutasi barang. Fungsi murni, dipakai bersama oleh UI dan mock API.
 * Backend wajib menegakkan aturan yang sama.
 */
import { aksiPersetujuan, type Pelaku } from './persetujuan.ts'
import type { Asset, MutasiBarang, MutasiJenis, PersetujuanAksi } from './types'

export const MUTASI_JENIS_LABEL: Record<MutasiJenis, string> = {
  ANTAR_SKPD: 'Antar SKPD',
  INTERNAL: 'Dalam SKPD',
}

/** Alasan aset tidak boleh dipindah, atau null bila boleh. */
export function alasanTolakMutasi(
  aset: Pick<Asset, 'status' | 'hilang'>,
  jenis: MutasiJenis,
): string | null {
  if (aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN') return 'Aset sudah dihapus dari daftar barang.'
  if (aset.hilang) return 'Aset tercatat hilang.'
  if (jenis === 'ANTAR_SKPD' && (aset.status === 'DIPINJAMKAN' || aset.status === 'DISEWA')) {
    return 'Aset sedang dimanfaatkan pihak lain.'
  }
  return null
}

/**
 * Antar SKPD: Admin BMD memverifikasi, lalu Kepala SKPD penerima menyetujui serah terima.
 * Mutasi dalam SKPD langsung berlaku saat dicatat.
 */
export function aksiMutasi(pelaku: Pelaku | null | undefined, item: MutasiBarang): PersetujuanAksi[] {
  if (item.status !== 'DIAJUKAN' && item.status !== 'DIVERIFIKASI') return []
  const skpd = item.status === 'DIVERIFIKASI' ? item.tujuan.skpdNama : item.asalSkpdNama
  return aksiPersetujuan(pelaku, skpd, item)
}

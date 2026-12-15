/**
 * Umur ekonomis yang melekat pada kodefikasi barang. Fungsi murni, dipakai bersama oleh
 * form aset, halaman pengaturan, dan mock API.
 */
import type { KodefikasiBarang, KodefikasiLevel } from './types'

export type SimpulKodefikasi = Pick<KodefikasiBarang, 'id' | 'parentId' | 'level'>

/**
 * Umur ekonomis dasar untuk satu kode barang, tanpa tambahan dari pemeliharaan.
 *
 * Dicari dari kode aset ke atas. Kode yang lebih rinci dari `level` dilewati, jadi `level`
 * adalah tingkat paling rinci yang boleh membedakan umur. Kode tanpa nilai mengikuti induknya.
 * Hasil `null` berarti belum ada aturan untuk kode tersebut.
 */
export function umurDariKodefikasi(
  kodefikasiId: string | undefined,
  daftar: readonly SimpulKodefikasi[],
  level: KodefikasiLevel,
  nilai: Readonly<Record<string, number>>,
  urutanLevel: readonly KodefikasiLevel[],
): number | null {
  const batas = urutanLevel.indexOf(level)
  const byId = new Map(daftar.map((k) => [k.id, k]))
  let simpul = kodefikasiId ? byId.get(kodefikasiId) : undefined
  // Batas langkah mencegah putaran tak berujung bila data induk rusak.
  for (let langkah = 0; simpul && langkah < urutanLevel.length; langkah++) {
    const umur = nilai[simpul.id]
    if (urutanLevel.indexOf(simpul.level) <= batas && umur !== undefined) return umur
    simpul = simpul.parentId ? byId.get(simpul.parentId) : undefined
  }
  return null
}

export interface DasarHitungUlang {
  tanggalPerolehan: string
  umurEkonomis: number
  masaManfaatPemeliharaan?: number
}

export interface HasilHitungUlang {
  umurEkonomis: number
}

/**
 * Umur baru aset setelah aturan umur ekonomis berubah, atau `null` bila umurnya tetap.
 * Tambahan masa manfaat dari pemeliharaan tetap dipertahankan di atas umur dasar yang baru.
 */
export function hitungUlangUmur(aset: DasarHitungUlang, umurDasar: number): HasilHitungUlang | null {
  const umurEkonomis = umurDasar + (aset.masaManfaatPemeliharaan ?? 0)
  if (umurEkonomis === aset.umurEkonomis) return null
  return { umurEkonomis }
}

/** Sisa waktu proses dalam milidetik dari laju yang sudah berjalan, atau `null` bila belum bisa ditaksir. */
export function sisaWaktuMs(dimulaiMs: number, diproses: number, total: number, sekarangMs: number): number | null {
  if (diproses <= 0 || total <= 0) return null
  const lajuPerItem = (sekarangMs - dimulaiMs) / diproses
  return Math.max(0, Math.round(lajuPerItem * (total - diproses)))
}

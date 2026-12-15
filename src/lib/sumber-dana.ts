/** Sumber dana: kategori mengikuti cara perolehan; realisasi dihitung dari nilai aset, tidak diketik. */
import type { CaraPerolehan, FundingSource } from './types'

/** Cara perolehan yang dibiayai anggaran sehingga punya pagu. Hibah, kerja sama, dan lainnya tidak. */
export const CARA_BERPAGU: CaraPerolehan[] = ['APBD', 'APBD_PROVINSI', 'APBN', 'PENGADAAN_MANDIRI']

export const berpagu = (cara: CaraPerolehan): boolean => CARA_BERPAGU.includes(cara)

/** Nama sumber dana untuk satu cara perolehan; nama yang sama di beberapa tahun muncul sekali. */
export const pilihanSumberDana = (daftar: FundingSource[], cara: CaraPerolehan): string[] => [
  ...new Set(daftar.filter((f) => f.jenis === cara).map((f) => f.nama)),
]

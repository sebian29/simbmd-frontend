/**
 * Pertambahan masa manfaat akibat pemeliharaan, berdasarkan matriks per golongan KIB.
 * Fungsi murni agar bisa diuji dan dipakai bersama oleh UI dan mock API.
 */
import type { KibCode, KibPemeliharaan, MatriksPemeliharaan, MatriksPemeliharaanPerKib } from './types'

export const KIB_PEMELIHARAAN: KibPemeliharaan[] = ['B', 'C', 'D', 'E', 'F', 'G']

const bawaan = (): MatriksPemeliharaan => ({
  rentang: [
    { sampaiPersen: 25, tambahTahun: 1 },
    { sampaiPersen: 50, tambahTahun: 2 },
    { sampaiPersen: 75, tambahTahun: 3 },
    { sampaiPersen: 100, tambahTahun: 4 },
  ],
  maksPersenMasaManfaat: 50,
})

/** Angka contoh. Instansi wajib mengisinya sesuai kebijakan akuntansi daerah. */
export const matriksBawaan = (): MatriksPemeliharaanPerKib =>
  Object.fromEntries(KIB_PEMELIHARAAN.map((kib) => [kib, bawaan()])) as MatriksPemeliharaanPerKib

export function galatMatriks(matriks: MatriksPemeliharaan | undefined): string | null {
  if (!matriks?.rentang?.length) return 'Isi minimal satu rentang.'
  let bawah = 0
  for (const baris of matriks.rentang) {
    if (!(baris.sampaiPersen > bawah)) return 'Batas atas tiap rentang harus lebih besar dari baris sebelumnya.'
    if (!Number.isInteger(baris.tambahTahun) || baris.tambahTahun < 0) return 'Tambahan tahun harus bilangan bulat 0 atau lebih.'
    bawah = baris.sampaiPersen
  }
  if (bawah !== 100) return 'Batas atas rentang terakhir harus 100%.'
  const maks = matriks.maksPersenMasaManfaat
  if (typeof maks !== 'number' || !(maks >= 0 && maks <= 100)) return 'Maksimal pertambahan harus 0 sampai 100%.'
  return null
}

export interface HasilPemeliharaan {
  /** Biaya pemeliharaan terhadap nilai aset, dalam persen. */
  persen: number
  tambahTahun: number
  /** True bila biaya melebihi nilai aset sehingga batas maksimal yang dipakai. */
  melebihi: boolean
}

export function hitungTambahanUmur(
  aset: { kib: KibCode; nilaiPerolehan: number; umurEkonomis: number },
  biaya: number,
  matriks: MatriksPemeliharaanPerKib,
): HasilPemeliharaan {
  const kosong = { persen: 0, tambahTahun: 0, melebihi: false }
  // Tanah tidak disusutkan; aset tanpa masa manfaat atau tanpa nilai tidak bertambah umurnya.
  if (aset.kib === 'A' || aset.umurEkonomis <= 0 || aset.nilaiPerolehan <= 0 || !(biaya > 0)) return kosong
  const persen = (biaya / aset.nilaiPerolehan) * 100
  const aturan = matriks[aset.kib]
  if (persen > 100) {
    return { persen, tambahTahun: Math.round((aset.umurEkonomis * aturan.maksPersenMasaManfaat) / 100), melebihi: true }
  }
  const baris = aturan.rentang.find((r) => persen <= r.sampaiPersen)
  return { persen, tambahTahun: baris?.tambahTahun ?? 0, melebihi: false }
}

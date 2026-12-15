/**
 * Kode register BMD: kode lokasi / kode barang / tahun perolehan / nomor urut pendaftaran.
 * Lebar tiap segmen mengikuti Lampiran Permendagri 108/2016.
 */

export interface BagianKodeLokasi {
  tingkat: 'PROVINSI' | 'KABUPATEN' | 'KOTA'
  kodeProvinsi: string
  kodeKabKota: string
  komptabilitas?: 'INTRAKOMPTABEL' | 'EKSTRAKOMPTABEL'
  /** 6 digit, kode SKPD pada master. */
  kodePengguna: string
  kodeKuasa?: string
  kodeSubKuasa?: string
}

const LEBAR_KODE_BARANG = [1, 1, 1, 2, 2, 2, 3]

const digit = (nilai: string | undefined, lebar: number): string =>
  (nilai ?? '').replace(/\D/g, '').slice(-lebar).padStart(lebar, '0')

/** Status kepemilikan, intra/ekstra, provinsi, kab/kota, pengguna, kuasa, sub kuasa. */
export const kodeLokasi = (b: BagianKodeLokasi): string =>
  [
    b.tingkat === 'PROVINSI' ? '11' : '12',
    b.komptabilitas === 'EKSTRAKOMPTABEL' ? '02' : '01',
    digit(b.kodeProvinsi, 2),
    b.tingkat === 'PROVINSI' ? '00' : digit(b.kodeKabKota, 2),
    digit(b.kodePengguna, 6),
    digit(b.kodeKuasa, 5),
    digit(b.kodeSubKuasa, 5),
  ].join('.')

/** Kode rekening yang belum sampai tingkat ketujuh dilengkapi dengan nol. */
export const kodeBarangLengkap = (kode: string): string => {
  const segmen = kode.split('.')
  return LEBAR_KODE_BARANG.map((lebar, i) => (segmen[i] ?? '').padStart(lebar, '0')).join('.')
}

export const susunRegister = (lokasi: string, barang: string, tahun: number, urut: number): string =>
  // join menghasilkan string utuh; hasil penyambungan bertahap memakan lebih banyak memori pada data masif.
  [lokasi, barang, tahun, String(urut).padStart(6, '0')].join('/')

export interface UraianRegister {
  lokasi: string
  barang: string
  tahun: number
  urut: number
}

export function uraiRegister(kode: string): UraianRegister | null {
  const [lokasi, barang, tahun, urut, ...sisa] = kode.split('/')
  if (!urut || sisa.length) return null
  return { lokasi, barang, tahun: Number(tahun), urut: Number(urut) }
}

/** Tanpa kode lokasi, untuk daftar yang sempit; kode lengkap tetap ada di rincian aset. */
export const registerRingkas = (kode: string): string =>
  uraiRegister(kode) ? kode.slice(kode.indexOf('/') + 1) : kode

/** Rincian teknis per golongan KIB. Dipakai form aset, detail aset, dan mock. */
import type { Asset, KibCode } from './types'

export type KunciRincian =
  | 'luas' | 'statusTanah' | 'noSertifikat' | 'tanggalSertifikat' | 'penggunaanTanah'
  | 'merk' | 'tipe' | 'ukuran' | 'bahan' | 'tahunPembuatan' | 'nomorPabrik' | 'noRangka' | 'noMesin' | 'platNo' | 'nomorBpkb' | 'warnaTnkb' | 'cc'
  | 'bertingkat' | 'beton' | 'jumlahLantai'
  | 'konstruksi' | 'panjangJalan' | 'lebarJalan' | 'jenisJalan' | 'statusJalan'
  | 'judul' | 'pencipta' | 'warna'
  | 'nilaiKontrak' | 'pelaksanaKontrak' | 'lokasiProyek' | 'targetSelesai' | 'persentaseKemajuan'

export interface FieldRincian {
  key: KunciRincian
  label: string
  tipe: 'teks' | 'angka' | 'tanggal' | 'yaTidak' | 'uang'
  contoh?: string
  /** Label pilihan untuk tipe yaTidak: [tidak, ya]. */
  pilihan?: [string, string]
  maks?: number
}

const teks = (key: KunciRincian, label: string, contoh?: string): FieldRincian => ({ key, label, tipe: 'teks', contoh })
const angka = (key: KunciRincian, label: string, maks?: number): FieldRincian => ({ key, label, tipe: 'angka', maks })

const LUAS = angka('luas', 'Luas (m²)')
const STATUS_TANAH = teks('statusTanah', 'Status hak tanah', 'mis. Hak Pakai')

export const RINCIAN_KIB: Record<KibCode, FieldRincian[]> = {
  A: [
    LUAS,
    STATUS_TANAH,
    teks('noSertifikat', 'Nomor sertifikat'),
    { key: 'tanggalSertifikat', label: 'Tanggal sertifikat', tipe: 'tanggal' },
    teks('penggunaanTanah', 'Penggunaan tanah', 'mis. Halaman kantor'),
  ],
  B: [
    teks('merk', 'Merk', 'mis. Lenovo'),
    teks('tipe', 'Tipe / model', 'mis. ThinkPad T14'),
    teks('ukuran', 'Ukuran'),
    teks('bahan', 'Bahan', 'mis. Besi'),
    angka('tahunPembuatan', 'Tahun pembuatan', new Date().getFullYear()),
    teks('nomorPabrik', 'Nomor pabrik / serial'),
    teks('platNo', 'Nomor polisi', 'mis. B 1234 CD'),
    teks('noRangka', 'Nomor rangka'),
    teks('noMesin', 'Nomor mesin'),
    teks('nomorBpkb', 'Nomor BPKB'),
    teks('warnaTnkb', 'Warna TNKB', 'mis. Merah'),
    angka('cc', 'Isi silinder (cc)'),
  ],
  C: [
    LUAS,
    { key: 'bertingkat', label: 'Bertingkat', tipe: 'yaTidak', pilihan: ['Tidak bertingkat', 'Bertingkat'] },
    { key: 'beton', label: 'Konstruksi beton', tipe: 'yaTidak', pilihan: ['Tidak beton', 'Beton'] },
    angka('jumlahLantai', 'Jumlah lantai'),
    STATUS_TANAH,
  ],
  D: [
    teks('konstruksi', 'Konstruksi', 'mis. Aspal hotmix'),
    angka('panjangJalan', 'Panjang (m)'),
    angka('lebarJalan', 'Lebar (m)'),
    LUAS,
    teks('jenisJalan', 'Jenis jalan atau jaringan', 'mis. Jalan lingkungan'),
    teks('statusJalan', 'Status jalan', 'mis. Jalan kabupaten'),
    STATUS_TANAH,
  ],
  E: [
    teks('judul', 'Judul buku atau karya'),
    teks('pencipta', 'Pencipta atau pengarang'),
    teks('bahan', 'Bahan', 'mis. Kayu'),
    teks('ukuran', 'Ukuran / dimensi', 'mis. 2 x 1,5 m'),
    teks('warna', 'Warna'),
  ],
  F: [
    { key: 'nilaiKontrak', label: 'Nilai kontrak', tipe: 'uang' },
    teks('pelaksanaKontrak', 'Pelaksana kontrak', 'mis. CV Karya Abadi'),
    teks('lokasiProyek', 'Lokasi proyek'),
    { key: 'targetSelesai', label: 'Target selesai', tipe: 'tanggal' },
    angka('persentaseKemajuan', 'Kemajuan fisik (%)', 100),
    LUAS,
    { key: 'bertingkat', label: 'Bertingkat', tipe: 'yaTidak', pilihan: ['Tidak bertingkat', 'Bertingkat'] },
    { key: 'beton', label: 'Konstruksi beton', tipe: 'yaTidak', pilihan: ['Tidak beton', 'Beton'] },
    STATUS_TANAH,
  ],
  G: [
    teks('judul', 'Judul atau nama karya'),
    teks('pencipta', 'Pencipta atau pemegang hak'),
  ],
}

export const KUNCI_RINCIAN: KunciRincian[] = [...new Set(Object.values(RINCIAN_KIB).flat().map((f) => f.key))]

/** Nilai rincian yang terisi, untuk ditampilkan pada detail aset. */
export function rincianTerisi(aset: Asset): [string, string][] {
  return RINCIAN_KIB[aset.kib].flatMap((f): [string, string][] => {
    const nilai = aset[f.key]
    if (nilai === undefined || nilai === '' || nilai === 0) return []
    if (f.tipe === 'yaTidak') return [[f.label, f.pilihan![nilai ? 1 : 0]]]
    if (f.tipe === 'uang') return [[f.label, `Rp ${new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(nilai))}`]]
    // Tahun tidak diberi pemisah ribuan.
    if (f.tipe === 'angka' && f.key !== 'tahunPembuatan') return [[f.label, new Intl.NumberFormat('id-ID').format(Number(nilai))]]
    return [[f.label, String(nilai)]]
  })
}

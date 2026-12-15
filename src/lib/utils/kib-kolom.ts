/** Kolom daftar barang per golongan, mengikuti susunan kolom KIB yang lazim dipakai. */
import { CARA_PEROLEHAN_LABEL, KONDISI_LABEL } from '$lib/types'
import type { Asset, PosAset } from '$lib/types'
import type { LaporanColumn, LaporanRow } from './laporan'
import { formatDate, formatNumber } from './format'

interface Susunan {
  columns: LaporanColumn[]
  baris: (aset: Asset, no: number) => LaporanRow
}

const gabung = (...bagian: (string | number | undefined)[]): string | undefined =>
  bagian.filter((b) => b !== undefined && b !== '').join('\n') || undefined

const angka = (n: number | undefined): string | undefined => (n ? formatNumber(n) : undefined)
const tanggal = (t: string | undefined): string | undefined => (t ? formatDate(t, 'short') : undefined)
const yaTidak = (nilai: boolean | undefined, ya: string, tidak: string): string | undefined =>
  nilai === undefined ? undefined : nilai ? ya : tidak

const kolom = (key: string, label: string, width: number, lain: Partial<LaporanColumn> = {}): LaporanColumn =>
  ({ key, label, width: `${width}%`, ...lain })

type Tengah = [LaporanColumn[], (a: Asset) => LaporanRow]

const tahunPerolehan = (a: Asset): string => a.tanggalPerolehan.slice(0, 4)
const dokumen = (a: Asset): string | undefined => gabung(a.nomorDokumen, tanggal(a.tanggalDokumen))

const UMUM: Tengah = [
  [kolom('jenis', 'Jenis Barang', 16), kolom('lokasi', 'Lokasi', 18), kolom('tahun', 'Tahun', 7, { align: 'center' })],
  (a) => ({
    jenis: a.jenis,
    lokasi: gabung(a.lokasiNama, a.ruangan),
    tahun: tahunPerolehan(a),
  }),
]

const TENGAH: Record<PosAset, Tengah> = {
  A: [
    [
      kolom('luas', 'Luas (m²)', 6, { align: 'right' }), kolom('tahun', 'Tahun', 4, { align: 'center' }),
      kolom('alamat', 'Letak / Alamat', 13), kolom('hak', 'Status Hak', 6),
      kolom('sertifikat', 'Sertifikat (Nomor, Tanggal)', 7), kolom('penggunaan', 'Penggunaan', 5),
    ],
    (a) => ({
      luas: angka(a.luas), tahun: tahunPerolehan(a), alamat: a.alamat || a.lokasiNama, hak: a.statusTanah,
      sertifikat: gabung(a.noSertifikat, tanggal(a.tanggalSertifikat)), penggunaan: a.penggunaanTanah,
    }),
  ],
  B: [
    [
      kolom('merk', 'Merk / Tipe', 8), kolom('ukuran', 'Ukuran / CC / Bahan', 7), kolom('tahun', 'Tahun', 4, { align: 'center' }),
      kolom('pabrik', 'Nomor Pabrik', 6), kolom('rangka', 'Nomor Rangka / Mesin', 9), kolom('polisi', 'Nomor Polisi / BPKB', 7),
    ],
    (a) => ({
      merk: gabung(a.merk, a.tipe), ukuran: gabung(a.ukuran, a.cc ? `${formatNumber(a.cc)} cc` : undefined, a.bahan),
      tahun: tahunPerolehan(a), pabrik: a.nomorPabrik, rangka: gabung(a.noRangka, a.noMesin), polisi: gabung(a.platNo, a.nomorBpkb),
    }),
  ],
  C: [
    [
      kolom('bangunan', 'Bertingkat / Beton', 7), kolom('luas', 'Luas Lantai (m²)', 6, { align: 'right' }),
      kolom('alamat', 'Letak / Alamat', 13), kolom('dokumen', 'Dokumen (Nomor, Tanggal)', 8), kolom('tanah', 'Status Tanah', 7),
    ],
    (a) => ({
      bangunan: gabung(yaTidak(a.bertingkat, 'Bertingkat', 'Tidak bertingkat'), yaTidak(a.beton, 'Beton', 'Tidak beton')),
      luas: angka(a.luas), alamat: a.alamat || a.lokasiNama, dokumen: dokumen(a), tanah: a.statusTanah,
    }),
  ],
  D: [
    [
      kolom('konstruksi', 'Konstruksi / Jenis', 8), kolom('ukuran', 'Panjang x Lebar (m)', 8, { align: 'right' }),
      kolom('luas', 'Luas (m²)', 5, { align: 'right' }), kolom('alamat', 'Letak / Alamat', 9),
      kolom('dokumen', 'Dokumen', 6), kolom('tanah', 'Status Tanah', 5),
    ],
    (a) => ({
      konstruksi: gabung(a.konstruksi, a.jenisJalan),
      ukuran: a.panjangJalan || a.lebarJalan ? `${angka(a.panjangJalan) ?? '-'} x ${angka(a.lebarJalan) ?? '-'}` : undefined,
      luas: angka(a.luas), alamat: a.alamat || a.lokasiNama, dokumen: dokumen(a), tanah: a.statusTanah,
    }),
  ],
  E: [
    [
      kolom('judul', 'Judul / Pencipta', 16), kolom('bahan', 'Bahan / Ukuran', 15),
      kolom('tahun', 'Tahun', 6, { align: 'center' }), kolom('jumlah', 'Jml', 4, { align: 'center' }),
    ],
    (a) => ({ judul: gabung(a.judul, a.pencipta), bahan: gabung(a.bahan, a.ukuran, a.warna), tahun: tahunPerolehan(a), jumlah: 1 }),
  ],
  F: [
    [
      kolom('bangunan', 'Bertingkat / Beton', 7), kolom('luas', 'Luas (m²)', 5, { align: 'right' }),
      kolom('alamat', 'Lokasi Proyek', 10), kolom('dokumen', 'Dokumen', 7),
      kolom('mulai', 'Tgl Mulai', 6, { align: 'center' }), kolom('kemajuan', 'Fisik (%) / Kontraktor', 6),
    ],
    (a) => ({
      bangunan: gabung(yaTidak(a.bertingkat, 'Bertingkat', 'Tidak bertingkat'), yaTidak(a.beton, 'Beton', 'Tidak beton')),
      luas: angka(a.luas), alamat: a.lokasiProyek || a.alamat || a.lokasiNama, dokumen: dokumen(a),
      mulai: tanggal(a.tanggalPerolehan),
      kemajuan: gabung(a.persentaseKemajuan === undefined ? undefined : `${a.persentaseKemajuan}%`, a.pelaksanaKontrak),
    }),
  ],
  G: [
    [kolom('judul', 'Judul / Nama Karya', 17), kolom('pencipta', 'Pencipta / Pemegang Hak', 15), kolom('tahun', 'Tahun', 9, { align: 'center' })],
    (a) => ({ judul: a.judul, pencipta: a.pencipta, tahun: tahunPerolehan(a) }),
  ],
  LAIN: UMUM,
  SEJARAH: UMUM,
}

export function susunanKib(pos: PosAset): Susunan {
  const [tengah, isi] = TENGAH[pos]
  return {
    columns: [
      kolom('no', 'No.', 3, { align: 'center' }),
      kolom('kodeBarang', 'Kode Barang', 9),
      kolom('nama', 'Nama / Jenis Barang', 13),
      kolom('register', 'NIBAR / Register', 10),
      ...tengah,
      kolom('asal', 'Asal Usul', 7),
      kolom('nilai', 'Harga (Rp)', 10, { align: 'right', format: 'number' }),
      kolom('ket', 'Kondisi', 7, { align: 'center' }),
    ],
    baris: (a, no) => ({
      no,
      kodeBarang: a.kodeRekening ?? a.golongan,
      nama: a.nama,
      register: a.nibar === a.kodeRegister ? a.kodeRegister : gabung(a.nibar, a.kodeRegister),
      ...isi(a),
      asal: CARA_PEROLEHAN_LABEL[a.caraPerolehan],
      nilai: a.nilaiPerolehan,
      ket: KONDISI_LABEL[a.kondisi],
    }),
  }
}

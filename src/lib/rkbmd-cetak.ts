/**
 * Susunan kolom cetak RKBMD pada Pengguna Barang.
 * Pemanfaatan, pemindahtanganan, dan penghapusan: lampiran Permendagri 7/2024.
 * Pengadaan dan pemeliharaan: lampiran Permendagri 19/2016.
 */
import type { RkbmdItem, RkbmdJenis, WorkflowStatus } from './types'

export interface SelJudul {
  teks: string
  rowspan?: number
  colspan?: number
}

export interface BarisCetak {
  /** Baris program pada format pengadaan dan pemeliharaan. */
  grup?: string
  sel: string[]
}

export interface TabelRkbmd {
  judul: string[]
  kepala: SelJudul[][]
  jumlahKolom: number
  /** Kolom yang dirata kanan, dimulai dari 0. */
  angka: number[]
  baris: BarisCetak[]
}

export type CakupanCetak = 'DIAJUKAN' | 'DISETUJUI'

export const CAKUPAN_STATUS: Record<CakupanCetak, WorkflowStatus[]> = {
  DIAJUKAN: ['DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'SELESAI'],
  DISETUJUI: ['DISETUJUI', 'SELESAI'],
}

const angka = (n: number | undefined): string => (n === undefined ? '-' : new Intl.NumberFormat('id-ID').format(n))
const nominal = (n: number | undefined): string =>
  n === undefined ? '-' : new Intl.NumberFormat('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)
const teks = (v: string | undefined): string => v?.trim() || '-'
const huruf = (i: number): string => String.fromCharCode(65 + (i % 26))

const satu = (teksSel: string): SelJudul => ({ teks: teksSel, rowspan: 2 })
const grup = (teksSel: string, colspan: number): SelJudul => ({ teks: teksSel, colspan })
const anak = (...daftar: string[]): SelJudul[] => daftar.map((t) => ({ teks: t }))

interface Format {
  kepala: SelJudul[][]
  jumlahKolom: number
  angka: number[]
  sel: (u: RkbmdItem, no: string) => string[]
}

const jumlahSatuan = (u: RkbmdItem) => `${angka(u.jumlah)} ${u.satuan}`
const identitas = (u: RkbmdItem, no: string) => [no, u.kodeBarang, u.namaBarang, teks(u.spesifikasi), teks(u.nibar), jumlahSatuan(u)]
const AWAL = ['No.', 'Kode Barang', 'Nama Barang', 'Spesifikasi Nama Barang', 'NIBAR', 'Jumlah Barang'].map((t) => ({ teks: t }))

const FORMAT: Record<RkbmdJenis, Format> = {
  PENGADAAN: {
    kepala: [
      [
        satu('No.'), satu('Program/Kegiatan/Output'), grup('Usulan BMD', 4), grup('Kebutuhan Maksimal', 2),
        grup('Data Barang yang dapat dioptimalkan', 4), grup('Kebutuhan Riil BMD', 2), satu('Keterangan'),
      ],
      anak('Kode Barang', 'Nama Barang', 'Jumlah', 'Satuan', 'Jumlah', 'Satuan', 'Kode Barang', 'Nama Barang', 'Jumlah', 'Satuan', 'Jumlah', 'Satuan'),
    ],
    jumlahKolom: 15,
    angka: [4, 6, 10, 12],
    sel: (u, no) => {
      // Barang yang dioptimalkan dicatat sebagai barang sejenis dengan yang diusulkan.
      const ada = (u.jumlahOptimalisasi ?? 0) > 0
      return [
        no, '', u.kodeBarang, u.namaBarang, angka(u.jumlah), u.satuan,
        angka(u.kebutuhanMaksimum), u.satuan,
        ada ? u.kodeBarang : '-', ada ? u.namaBarang : '-', angka(u.jumlahOptimalisasi ?? 0), u.satuan,
        angka(u.kebutuhanRiil), u.satuan, u.keterangan ?? '',
      ]
    },
  },
  PEMELIHARAAN: {
    kepala: [
      [
        { teks: 'No.', rowspan: 3 }, { teks: 'Program/Kegiatan/Output', rowspan: 3 },
        grup('Barang Yang Dipelihara', 8), grup('Usulan Kebutuhan Pemeliharaan', 3), { teks: 'Keterangan', rowspan: 3 },
      ],
      [
        satu('Kode Barang'), satu('Nama Barang'), satu('Jumlah'), satu('Satuan'), satu('Status Barang'),
        grup('Kondisi Barang', 3), satu('Nama Pemeliharaan'), satu('Jumlah'), satu('Satuan'),
      ],
      anak('B', 'RR', 'RB'),
    ],
    jumlahKolom: 14,
    angka: [4, 11],
    sel: (u, no) => [
      no, '', u.kodeBarang, u.namaBarang, angka(u.jumlah), u.satuan, teks(u.statusBarang),
      u.kondisi === 'BAIK' ? angka(u.jumlah) : '',
      u.kondisi === 'RUSAK_RINGAN' ? angka(u.jumlah) : '',
      u.kondisi === 'RUSAK_BERAT' ? angka(u.jumlah) : '',
      teks(u.namaPemeliharaan), angka(u.jumlah), u.satuan, u.keterangan ?? '',
    ],
  },
  PEMANFAATAN: {
    kepala: [[...AWAL, ...anak('Lokasi', 'Peruntukan', 'Bentuk Pemanfaatan', 'Jangka Waktu', 'Ket.')]],
    jumlahKolom: 11,
    angka: [],
    sel: (u, no) => [...identitas(u, no), teks(u.lokasi), teks(u.peruntukan), teks(u.bentuk), teks(u.jangkaWaktu), u.keterangan ?? ''],
  },
  PEMINDAHTANGANAN: {
    kepala: [[...AWAL, ...anak('Lokasi', 'Nilai Perolehan (Rp)', 'Bentuk Pemindahtanganan', 'Alasan Rencana Pemindahtanganan', 'Ket.')]],
    jumlahKolom: 11,
    angka: [7],
    sel: (u, no) => [...identitas(u, no), teks(u.lokasi), nominal(u.nilaiPerolehan), teks(u.bentuk), teks(u.alasan), u.keterangan ?? ''],
  },
  PENGHAPUSAN: {
    kepala: [[...AWAL, ...anak('Nilai Perolehan (Rp)', 'Alasan Rencana Penghapusan', 'Ket.')]],
    jumlahKolom: 9,
    angka: [6],
    sel: (u, no) => [...identitas(u, no), nominal(u.nilaiPerolehan), teks(u.alasan), u.keterangan ?? ''],
  },
}

const berprogram = (jenis: RkbmdJenis) => jenis === 'PENGADAAN' || jenis === 'PEMELIHARAAN'

export function judulRkbmd(jenis: RkbmdJenis, skpd: string, tahun: number): string[] {
  const nama = jenis.toUpperCase()
  return berprogram(jenis)
    ? [`USULAN RENCANA KEBUTUHAN ${nama} BARANG MILIK DAERAH`, `(RENCANA ${nama})`, `PENGGUNA BARANG ${skpd.toUpperCase()}`, `TAHUN ${tahun}`]
    : ['RENCANA KEBUTUHAN BARANG MILIK DAERAH', `(RENCANA ${nama})`, `PENGGUNA BARANG ${skpd.toUpperCase()}`, `TAHUN ANGGARAN ${tahun}`]
}

export interface PilihanCetak {
  jenis: RkbmdJenis
  skpd: string
  tahun: number
  cakupan: CakupanCetak
}

export function tabelRkbmd(usulan: RkbmdItem[], { jenis, skpd, tahun, cakupan }: PilihanCetak): TabelRkbmd {
  const format = FORMAT[jenis]
  const dipakai = usulan
    .filter((u) => u.jenis === jenis && u.skpdNama === skpd && u.tahunAnggaran === tahun && CAKUPAN_STATUS[cakupan].includes(u.status))
    .sort((a, b) => (a.program ?? '').localeCompare(b.program ?? '') || a.kodeBarang.localeCompare(b.kodeBarang))

  const baris: BarisCetak[] = []
  let program: string | undefined
  let urutProgram = 0
  dipakai.forEach((u, i) => {
    if (berprogram(jenis) && teks(u.program) !== program) {
      program = teks(u.program)
      const sel = Array<string>(format.jumlahKolom).fill('')
      baris.push({ grup: `${huruf(urutProgram++)}. ${program}`, sel })
    }
    baris.push({ sel: format.sel(u, String(i + 1)) })
  })

  return { judul: judulRkbmd(jenis, skpd, tahun), kepala: format.kepala, jumlahKolom: format.jumlahKolom, angka: format.angka, baris }
}

/**
 * Penyusun dokumen laporan BMD sesuai Permendagri 47/2021.
 *
 * Seluruh fungsi di sini murni (tanpa akses jaringan) agar mudah dipindahkan
 * ke endpoint laporan Spring Boot di masa mendatang: backend cukup mengirim
 * struktur `LaporanDokumen`, atau frontend tetap memakai penyusun ini di atas
 * data yang sudah diterima.
 */
import type { PejabatDaerah } from '../setup'
import type {
  Asset,
  AssetMutation,
  Disposal,
  KibCode,
  Kondisi,
  Maintenance,
  OpnameSession,
  Skpd,
  Utilization,
} from '$lib/types'
import type { PosAset } from '$lib/types'
import { POS_NON_KIB_LABEL, posAset } from '$lib/reklasifikasi'
import {
  KIB_REF,
  KONDISI_LABEL,
} from '$lib/types'
import type { IconName } from '$lib/components/icons'
import { formatDate, formatNumber, formatRupiah, titleCase } from './format'

export const KIB_KEYS: KibCode[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G']

const POS_KEYS: PosAset[] = [...KIB_KEYS, 'LAIN', 'SEJARAH']
const posKode = (pos: PosAset): string =>
  pos === 'LAIN' ? 'Lainnya' : pos === 'SEJARAH' ? 'Sejarah' : `KIB ${pos}`
const posNama = (pos: PosAset): string =>
  pos === 'LAIN' || pos === 'SEJARAH' ? POS_NON_KIB_LABEL[pos] : KIB_REF[pos].nama

export const PERATURAN_BMD =
  'Peraturan Menteri Dalam Negeri Nomor 47 Tahun 2021 tentang Tata Cara Pelaksanaan Pembukuan, Inventarisasi, dan Pelaporan Barang Milik Daerah'

export type LaporanJenis =
  | 'REKAP_BMD'
  | 'KIB'
  | 'MUTASI'
  | 'KONDISI'
  | 'OPNAME'
  | 'PEMANFAATAN_PENGHAPUSAN'
  | 'PENYUSUTAN'
  | 'PEMELIHARAAN'

export interface LaporanDef {
  jenis: LaporanJenis
  kode: string
  judul: string
  ringkas: string
  ikon: IconName
}

export const LAPORAN_DEFS: LaporanDef[] = [
  {
    jenis: 'REKAP_BMD',
    kode: 'Lampiran II',
    judul: 'Rekapitulasi BMD',
    ringkas: 'Jumlah dan nilai aset per SKPD serta per golongan KIB.',
    ikon: 'grid',
  },
  {
    jenis: 'KIB',
    kode: 'Lampiran I',
    judul: 'KIB A-G Kolektif',
    ringkas: 'Daftar inventaris barang per golongan KIB dalam satu dokumen.',
    ikon: 'book',
  },
  {
    jenis: 'MUTASI',
    kode: 'Lampiran III',
    judul: 'Mutasi BMD',
    ringkas: 'Perolehan, pemindahan, revaluasi, dan penghapusan aset.',
    ikon: 'refresh',
  },
  {
    jenis: 'KONDISI',
    kode: 'Lampiran IV',
    judul: 'Kondisi Barang',
    ringkas: 'Rekap kondisi baik, rusak ringan, dan rusak berat.',
    ikon: 'activity',
  },
  {
    jenis: 'OPNAME',
    kode: 'Lampiran V',
    judul: 'Opname / Sensus',
    ringkas: 'Progres sensus fisik dan selisih hasil opname.',
    ikon: 'clipboard',
  },
  {
    jenis: 'PEMANFAATAN_PENGHAPUSAN',
    kode: 'Lampiran VI',
    judul: 'Pemanfaatan & Penghapusan',
    ringkas: 'Perjanjian pemanfaatan dan usulan penghapusan aset.',
    ikon: 'handshake',
  },
  {
    jenis: 'PENYUSUTAN',
    kode: 'Lampiran VII',
    judul: 'Penyusutan Aset',
    ringkas: 'Jadwal dan akumulasi penyusutan aset tetap per tahun perolehan.',
    ikon: 'coins',
  },
  {
    jenis: 'PEMELIHARAAN',
    kode: 'Lampiran VIII',
    judul: 'Pemeliharaan Barang',
    ringkas: 'Riwayat dan realisasi pemeliharaan, perbaikan, dan rehabilitasi BMD.',
    ikon: 'wrench',
  },
]

export interface LaporanFilter {
  skpdId?: string
  kib?: string
  tahun?: string
  tahunDari?: string
  tahunSampai?: string
  dari?: string
  sampai?: string
}

export interface LaporanContext {
  assets: Asset[]
  mutations: AssetMutation[]
  opname: OpnameSession[]
  utilizations: Utilization[]
  disposals: Disposal[]
  maintenance: Maintenance[]
  skpdList: Skpd[]
  /** Penanda tangan laporan tingkat daerah. */
  pejabat?: PejabatDaerah
  filter: LaporanFilter
  generatedAt: Date
}

export type LaporanAlign = 'left' | 'center' | 'right'
export type LaporanColumnFormat = 'text' | 'currency' | 'number' | 'percent' | 'date'

export interface LaporanColumn {
  key: string
  label: string
  align?: LaporanAlign
  width?: string
  format?: LaporanColumnFormat
  strong?: boolean
}

export type LaporanRow = Record<string, string | number | null | undefined>

export interface LaporanTable {
  title?: string
  note?: string
  columns: LaporanColumn[]
  rows: LaporanRow[]
  totals?: LaporanRow
  /** Mulai halaman baru saat dicetak (dipakai antar golongan KIB). */
  breakBefore?: boolean
  emptyText?: string
}

export interface LaporanMetric {
  label: string
  value: string
  hint?: string
}

export interface LaporanSignature {
  peran: string
  jabatan: string
  skpd: string
  nama: string
  nip?: string
}

export interface LaporanDokumen {
  jenis: LaporanJenis
  kode: string
  judul: string
  subjudul: string
  peraturan: string
  instansi: string
  /** Baris SKPD pada kop. Kosong untuk laporan tingkat daerah. */
  unit: string
  unitAlamat?: string
  unitTelepon?: string
  periode: string
  filter: { label: string; value: string }[]
  metrics: LaporanMetric[]
  tables: LaporanTable[]
  catatan: string
  ttd: { kiri: LaporanSignature; kanan: LaporanSignature }
  jumlahBaris: number
}

const MUTASI_LABEL: Record<AssetMutation['jenis'], string> = {
  REKLASIFIKASI: 'Reklasifikasi',
  PEROLEHAN: 'Perolehan',
  MUTASI_INTERNAL: 'Mutasi Internal',
  PINDAH_SKPD: 'Pindah SKPD',
  REVALUASI: 'Revaluasi',
  PENYUSUTAN: 'Penyusutan',
  PEMELIHARAAN: 'Pemeliharaan',
  PEMANFAATAN: 'Pemanfaatan',
  PENGHAPUSAN: 'Penghapusan',
}

const BENTUK_LABEL: Record<Utilization['bentuk'], string> = {
  SEWA: 'Sewa',
  PINJAM_PAKAI: 'Pinjam Pakai',
  KSP: 'Kerja Sama Pemanfaatan',
  BOT: 'Bangun Guna Serah',
  KSPI: 'Kerja Sama Penyediaan Infrastruktur',
  KERJA_SAMA_PEMANFAATAN: 'Kerja Sama Pemanfaatan',
}

const CARA_HAPUS_LABEL: Record<Disposal['cara'], string> = {
  PENJUALAN: 'Penjualan',
  TUKAR_MENUKAR: 'Tukar Menukar',
  HIBAH: 'Hibah',
  PEMUSNAHAN: 'Pemusnahan',
  SEBAB_LAIN: 'Sebab Lain-Lain',
}

const sumAssets = (rows: Asset[], key: 'nilaiPerolehan' | 'nilaiBuku'): number =>
  rows.reduce((total, row) => total + Number(row[key] ?? 0), 0)

const isKib = (value: string): value is KibCode => KIB_KEYS.includes(value as KibCode)

const selectedSkpd = (ctx: LaporanContext): Skpd | undefined =>
  ctx.skpdList.find((skpd) => skpd.id === ctx.filter.skpdId)

const filterSkpdEntry = (ctx: LaporanContext): { label: string; value: string } => ({
  label: 'Pengguna Barang (SKPD)',
  value: selectedSkpd(ctx)?.nama ?? 'Seluruh perangkat daerah',
})

const filterKibEntry = (ctx: LaporanContext): { label: string; value: string } => {
  const kib = ctx.filter.kib ?? ''
  return {
    label: 'Golongan KIB',
    value: isKib(kib) ? `KIB ${kib} - ${KIB_REF[kib].nama}`
      : kib === 'LAIN' || kib === 'SEJARAH' ? POS_NON_KIB_LABEL[kib]
      : 'Semua golongan dan pos',
  }
}

const filterTahunEntry = (ctx: LaporanContext): { label: string; value: string } => ({
  label: 'Tahun Perolehan',
  value: ctx.filter.tahun ? `Tahun ${ctx.filter.tahun}` : 'Semua tahun',
})

const filterTahunRangeEntry = (ctx: LaporanContext): { label: string; value: string } => {
  const { tahunDari, tahunSampai } = ctx.filter
  if (!tahunDari && !tahunSampai) return { label: 'Rentang Tahun Perolehan', value: 'Semua tahun' }
  return {
    label: 'Rentang Tahun Perolehan',
    value: `${tahunDari ? tahunDari : 'Awal'} s.d. ${tahunSampai ? tahunSampai : 'Sekarang'}`,
  }
}

const filterRentangEntry = (ctx: LaporanContext): { label: string; value: string } => {
  const { dari, sampai } = ctx.filter
  if (!dari && !sampai) return { label: 'Rentang Periode', value: 'Semua periode' }
  return {
    label: 'Rentang Periode',
    value: `${dari ? formatDate(dari, 'long') : 'Awal'} s.d. ${sampai ? formatDate(sampai, 'long') : formatDate(ctx.generatedAt, 'long')}`,
  }
}

const periodeLabel = (ctx: LaporanContext): string => {
  const { dari, sampai, tahun, tahunDari, tahunSampai } = ctx.filter
  if (dari || sampai) {
    return `Periode ${dari ? formatDate(dari, 'long') : 'awal'} s.d. ${sampai ? formatDate(sampai, 'long') : formatDate(ctx.generatedAt, 'long')}`
  }
  if (tahunDari || tahunSampai) {
    return `Tahun Perolehan ${tahunDari ? tahunDari : 'awal'} s.d. ${tahunSampai ? tahunSampai : 'sekarang'}`
  }
  if (tahun) return `Tahun Anggaran ${tahun}`
  return `Posisi data per ${formatDate(ctx.generatedAt, 'long')}`
}

const signature = (ctx: LaporanContext): LaporanDokumen['ttd'] => {
  const skpd = selectedSkpd(ctx)
  const instansi = skpd?.nama ?? 'Seluruh Perangkat Daerah'
  const pejabat = ctx.pejabat
  if (!skpd && pejabat) {
    const tandaTangan = (peran: string, jabatan: string, nama: string, nip: string) => ({
      peran,
      jabatan,
      skpd: '',
      nama: nama || '................................',
      nip: `NIP. ${nip || '................................'}`,
    })
    return {
      kiri: tandaTangan('Mengetahui / Menyetujui,', 'Pengelola Barang', pejabat.pengelolaNama, pejabat.pengelolaNip),
      kanan: tandaTangan('Disusun oleh,', 'Pejabat Penatausahaan Barang', pejabat.penatausahaanNama, pejabat.penatausahaanNip),
    }
  }
  return {
    kiri: {
      peran: 'Mengetahui / Menyetujui,',
      jabatan: 'Pengguna Barang / Kuasa Pengguna Barang',
      skpd: instansi,
      nama: skpd?.kepala ?? '................................',
      nip: 'NIP. ................................',
    },
    kanan: {
      peran: 'Pengurus Barang Pengguna,',
      jabatan: 'Pengurus Barang',
      skpd: instansi,
      nama: skpd?.pengurusBarang ?? '................................',
      nip: 'NIP. ................................',
    },
  }
}

const catatanDokumen =
  'Laporan ini disusun dari data SIMBMD sesuai kaidah penatausahaan Barang Milik Daerah pada Permendagri 47/2021. Wajib dimutakhirkan apabila terjadi perubahan data aset, mutasi, atau hasil opname fisik.'

const dokumenBase = (
  ctx: LaporanContext,
  def: LaporanDef,
  subjudul: string,
  filter: { label: string; value: string }[],
  metrics: LaporanMetric[],
  tables: LaporanTable[],
  jumlahBaris: number,
): LaporanDokumen => ({
  jenis: def.jenis,
  kode: def.kode,
  judul: def.judul,
  subjudul,
  peraturan: PERATURAN_BMD,
  instansi: selectedSkpd(ctx)?.nama ?? 'Seluruh Perangkat Daerah',
  unit: selectedSkpd(ctx)?.nama ?? '',
  unitAlamat: selectedSkpd(ctx)?.alamat,
  unitTelepon: selectedSkpd(ctx)?.telepon,
  periode: periodeLabel(ctx),
  filter,
  metrics,
  tables,
  catatan: catatanDokumen,
  ttd: signature(ctx),
  jumlahBaris,
})

const defOf = (jenis: LaporanJenis): LaporanDef =>
  LAPORAN_DEFS.find((item) => item.jenis === jenis) ?? LAPORAN_DEFS[0]

/* ───────────────────── Rekapitulasi BMD per SKPD/KIB ───────────────────── */

function buildRekap(ctx: LaporanContext): LaporanDokumen {
  const skpdId = ctx.filter.skpdId
  const skpdRows: LaporanRow[] = ctx.skpdList
    .filter((skpd) => !skpdId || skpd.id === skpdId)
    .map((skpd, index) => {
      const owned = ctx.assets.filter((asset) => asset.skpdId === skpd.id)
      const row: LaporanRow = { no: index + 1, skpd: skpd.singkatan }
      for (const kib of POS_KEYS) {
        row[kib] = owned.filter((asset) => posAset(asset) === kib).length
      }
      row.jumlah = owned.length
      row.nilai = sumAssets(owned, 'nilaiPerolehan')
      return row
    })
    .filter((row) => Boolean(skpdId) || Number(row.jumlah) > 0)

  const skpdTotals: LaporanRow = { no: '', skpd: 'JUMLAH' }
  for (const kib of POS_KEYS) {
    skpdTotals[kib] = skpdRows.reduce((total, row) => total + Number(row[kib] ?? 0), 0)
  }
  skpdTotals.jumlah = skpdRows.reduce((total, row) => total + Number(row.jumlah ?? 0), 0)
  skpdTotals.nilai = skpdRows.reduce((total, row) => total + Number(row.nilai ?? 0), 0)

  const kibRows: LaporanRow[] = POS_KEYS.map((kib) => {
    const owned = ctx.assets.filter((asset) => posAset(asset) === kib)
    return {
      kib: posKode(kib),
      uraian: posNama(kib),
      jumlah: owned.length,
      nilaiPerolehan: sumAssets(owned, 'nilaiPerolehan'),
      nilaiBuku: sumAssets(owned, 'nilaiBuku'),
    }
  }).filter((row) => Number(row.jumlah) > 0)

  const kibTotals: LaporanRow = { kib: 'JUMLAH', uraian: '' }
  kibTotals.jumlah = kibRows.reduce((total, row) => total + Number(row.jumlah ?? 0), 0)
  kibTotals.nilaiPerolehan = kibRows.reduce((total, row) => total + Number(row.nilaiPerolehan ?? 0), 0)
  kibTotals.nilaiBuku = kibRows.reduce((total, row) => total + Number(row.nilaiBuku ?? 0), 0)

  const totalAset = ctx.assets.length
  const totalNilai = sumAssets(ctx.assets, 'nilaiPerolehan')
  const totalBuku = sumAssets(ctx.assets, 'nilaiBuku')
  const totalSkpd = new Set(ctx.assets.map((asset) => asset.skpdId)).size

  return dokumenBase(
    ctx,
    defOf('REKAP_BMD'),
    'Rekapitulasi Barang Milik Daerah per Pengguna Barang dan Golongan KIB',
    [filterSkpdEntry(ctx), filterKibEntry(ctx), filterTahunEntry(ctx)],
    [
      { label: 'Jumlah Aset', value: `${formatNumber(totalAset)} unit` },
      { label: 'Nilai Perolehan', value: formatRupiah(totalNilai) },
      { label: 'Nilai Buku', value: formatRupiah(totalBuku) },
      { label: 'SKPD Terdata', value: `${formatNumber(totalSkpd)} SKPD` },
    ],
    [
      {
        title: 'A. Rekapitulasi per Pengguna Barang (SKPD)',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '5%' },
          { key: 'skpd', label: 'SKPD', width: '13%' },
          ...POS_KEYS.map((kib) => ({
            key: kib,
            label: kib === 'LAIN' ? 'Lain' : kib === 'SEJARAH' ? 'Sjrh' : kib,
            align: 'center' as const,
            width: '5%',
            format: 'number' as const,
          })),
          { key: 'jumlah', label: 'Jumlah', align: 'center', width: '8%', format: 'number' },
          { key: 'nilai', label: 'Nilai Perolehan (Rp)', align: 'right', width: '19%', format: 'currency' },
        ],
        rows: skpdRows,
        totals: skpdTotals,
      },
      {
        title: 'B. Rekapitulasi per Golongan KIB',
        columns: [
          { key: 'kib', label: 'KIB', width: '12%' },
          { key: 'uraian', label: 'Uraian Golongan', width: '40%' },
          { key: 'jumlah', label: 'Jumlah Unit', align: 'center', width: '12%', format: 'number' },
          { key: 'nilaiPerolehan', label: 'Nilai Perolehan (Rp)', align: 'right', width: '18%', format: 'currency' },
          { key: 'nilaiBuku', label: 'Nilai Buku (Rp)', align: 'right', width: '18%', format: 'currency' },
        ],
        rows: kibRows,
        totals: kibTotals,
      },
    ],
    totalAset,
  )
}

/* ─────────────────────────── KIB A-F kolektif ─────────────────────────── */

function buildKib(ctx: LaporanContext): LaporanDokumen {
  const tables: LaporanTable[] = []
  const skpdSingkatan = new Map(ctx.skpdList.map((skpd) => [skpd.id, skpd.singkatan]))
  let nomorTabel = 0

  for (const kib of POS_KEYS) {
    const owned = ctx.assets
      .filter((asset) => posAset(asset) === kib)
      .sort((a, b) => a.kodeRegister.localeCompare(b.kodeRegister, 'id'))
    if (owned.length === 0) continue

    const total = sumAssets(owned, 'nilaiPerolehan')
    tables.push({
      title: kib === 'LAIN' ? 'Aset Lainnya' : kib === 'SEJARAH' ? 'Daftar Barang Bersejarah (di luar neraca, tanpa nilai)' : `KIB ${kib} - ${KIB_REF[kib].nama}`,
      breakBefore: nomorTabel > 0,
      columns: [
        { key: 'no', label: 'No.', align: 'center', width: '4%' },
        { key: 'kodeRegister', label: 'Kode Register', width: '15%' },
        { key: 'nama', label: 'Nama Barang', width: '20%' },
        { key: 'jenis', label: 'Jenis / Spesifikasi', width: '15%' },
        { key: 'skpd', label: 'SKPD', width: '8%' },
        { key: 'lokasi', label: 'Lokasi', width: '10%' },
        { key: 'tanggal', label: 'Tgl Perolehan', align: 'center', width: '7%', format: 'date' },
        { key: 'nilai', label: 'Nilai Perolehan', align: 'right', width: '14%', format: 'currency' },
        { key: 'kondisi', label: 'Kondisi', align: 'center', width: '7%' },
      ],
      rows: owned.map((asset, index) => ({
        no: index + 1,
        kodeRegister: asset.kodeRegister,
        nama: asset.nama,
        jenis: asset.jenis,
        skpd: skpdSingkatan.get(asset.skpdId) ?? asset.skpdNama,
        lokasi: asset.ruangan ? `${asset.lokasiNama} (${asset.ruangan})` : asset.lokasiNama,
        tanggal: asset.tanggalPerolehan,
        nilai: asset.nilaiPerolehan,
        kondisi: KONDISI_LABEL[asset.kondisi],
      })),
      totals: {
        no: '',
        kodeRegister: 'JUMLAH',
        nama: `${formatNumber(owned.length)} unit`,
        nilai: total,
      },
    })
    nomorTabel += 1
  }

  const totalNilai = sumAssets(ctx.assets, 'nilaiPerolehan')
  const totalBuku = sumAssets(ctx.assets, 'nilaiBuku')
  const intra = ctx.assets.filter((asset) => asset.komptabilitas === 'INTRAKOMPTABEL').length
  const ekstra = ctx.assets.filter((asset) => asset.komptabilitas === 'EKSTRAKOMPTABEL').length

  return dokumenBase(
    ctx,
    defOf('KIB'),
    'Daftar Inventaris Barang per Golongan KIB',
    [filterSkpdEntry(ctx), filterKibEntry(ctx), filterTahunEntry(ctx)],
    [
      { label: 'Jumlah Aset', value: `${formatNumber(ctx.assets.length)} unit` },
      { label: 'Nilai Perolehan', value: formatRupiah(totalNilai) },
      { label: 'Nilai Buku', value: formatRupiah(totalBuku) },
      {
        label: 'Komptabilitas',
        value: `${formatNumber(intra)} intra`,
        hint: `${formatNumber(ekstra)} ekstrakomptabel`,
      },
    ],
    tables,
    ctx.assets.length,
  )
}

/* ──────────────────────────── Mutasi BMD ──────────────────────────── */

function buildMutasi(ctx: LaporanContext): LaporanDokumen {
  const byId = new Map(ctx.assets.map((asset) => [asset.id, asset]))
  const { dari = '', sampai = '' } = ctx.filter

  const filtered = ctx.mutations
    .filter((mutation) => byId.has(mutation.assetId))
    .filter((mutation) => !dari || mutation.tanggal.slice(0, 10) >= dari)
    .filter((mutation) => !sampai || mutation.tanggal.slice(0, 10) <= sampai)
    .sort((a, b) => b.tanggal.localeCompare(a.tanggal))

  const rows: LaporanRow[] = filtered.map((mutation, index) => {
    const asset = byId.get(mutation.assetId)
    return {
      no: index + 1,
      tanggal: mutation.tanggal,
      kodeRegister: asset?.kodeRegister ?? '-',
      nama: asset?.nama ?? '-',
      jenis: MUTASI_LABEL[mutation.jenis] ?? mutation.jenis,
      keterangan: mutation.keterangan,
      nilai: mutation.nilai,
      oleh: mutation.oleh,
    }
  })

  const totalNilai = filtered.reduce((total, mutation) => total + Number(mutation.nilai ?? 0), 0)

  const jenisRows: LaporanRow[] = Object.entries(MUTASI_LABEL)
    .map(([jenis, label]) => {
      const owned = filtered.filter((mutation) => mutation.jenis === jenis)
      return {
        jenis: label,
        jumlah: owned.length,
        nilai: owned.reduce((total, mutation) => total + Number(mutation.nilai ?? 0), 0),
      }
    })
    .filter((row) => Number(row.jumlah) > 0)

  const jenisTotals: LaporanRow = { jenis: 'JUMLAH' }
  jenisTotals.jumlah = jenisRows.reduce((total, row) => total + Number(row.jumlah ?? 0), 0)
  jenisTotals.nilai = jenisRows.reduce((total, row) => total + Number(row.nilai ?? 0), 0)

  return dokumenBase(
    ctx,
    defOf('MUTASI'),
    'Riwayat Mutasi dan Perubahan Status Barang Milik Daerah',
    [filterSkpdEntry(ctx), filterKibEntry(ctx), filterTahunEntry(ctx), filterRentangEntry(ctx)],
    [
      { label: 'Jumlah Mutasi', value: `${formatNumber(filtered.length)} transaksi` },
      { label: 'Jenis Mutasi', value: `${formatNumber(jenisRows.length)} jenis` },
      { label: 'Nilai Mutasi', value: formatRupiah(totalNilai) },
      { label: 'Aset Terdampak', value: `${formatNumber(new Set(filtered.map((m) => m.assetId)).size)} aset` },
    ],
    [
      {
        title: 'A. Rincian Mutasi BMD',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'tanggal', label: 'Tanggal', align: 'center', width: '9%', format: 'date' },
          { key: 'kodeRegister', label: 'Kode Register', width: '16%' },
          { key: 'nama', label: 'Nama Aset', width: '20%' },
          { key: 'jenis', label: 'Jenis Mutasi', width: '12%' },
          { key: 'keterangan', label: 'Uraian', width: '21%' },
          { key: 'nilai', label: 'Nilai (Rp)', align: 'right', width: '11%', format: 'currency' },
          { key: 'oleh', label: 'Oleh', width: '7%' },
        ],
        rows,
        totals: { no: '', kodeRegister: 'JUMLAH', nilai: totalNilai },
      },
      {
        title: 'B. Rekapitulasi Mutasi per Jenis',
        columns: [
          { key: 'jenis', label: 'Jenis Mutasi', width: '50%' },
          { key: 'jumlah', label: 'Jumlah Transaksi', align: 'center', width: '20%', format: 'number' },
          { key: 'nilai', label: 'Nilai (Rp)', align: 'right', width: '30%', format: 'currency' },
        ],
        rows: jenisRows,
        totals: jenisTotals,
      },
    ],
    filtered.length,
  )
}

/* ─────────────────────────── Kondisi barang ─────────────────────────── */

function buildKondisi(ctx: LaporanContext): LaporanDokumen {
  const skpdId = ctx.filter.skpdId

  const countKondisi = (rows: Asset[], kondisi: Kondisi): number =>
    rows.filter((asset) => asset.kondisi === kondisi).length

  const skpdRows: LaporanRow[] = ctx.skpdList
    .filter((skpd) => !skpdId || skpd.id === skpdId)
    .map((skpd, index) => {
      const owned = ctx.assets.filter((asset) => asset.skpdId === skpd.id)
      return {
        no: index + 1,
        skpd: skpd.singkatan,
        baik: countKondisi(owned, 'BAIK'),
        rusakRingan: countKondisi(owned, 'RUSAK_RINGAN'),
        rusakBerat: countKondisi(owned, 'RUSAK_BERAT'),
        jumlah: owned.length,
        nilai: sumAssets(owned, 'nilaiPerolehan'),
      }
    })
    .filter((row) => Boolean(skpdId) || Number(row.jumlah) > 0)

  const skpdTotals: LaporanRow = { no: '', skpd: 'JUMLAH' }
  for (const key of ['baik', 'rusakRingan', 'rusakBerat', 'jumlah', 'nilai']) {
    skpdTotals[key] = skpdRows.reduce((total, row) => total + Number(row[key] ?? 0), 0)
  }

  const kibRows: LaporanRow[] = POS_KEYS.map((kib) => {
    const owned = ctx.assets.filter((asset) => posAset(asset) === kib)
    return {
      kib: posKode(kib),
      uraian: posNama(kib),
      baik: countKondisi(owned, 'BAIK'),
      rusakRingan: countKondisi(owned, 'RUSAK_RINGAN'),
      rusakBerat: countKondisi(owned, 'RUSAK_BERAT'),
      jumlah: owned.length,
      nilaiBuku: sumAssets(owned, 'nilaiBuku'),
    }
  }).filter((row) => Number(row.jumlah) > 0)

  const kibTotals: LaporanRow = { kib: 'JUMLAH', uraian: '' }
  for (const key of ['baik', 'rusakRingan', 'rusakBerat', 'jumlah', 'nilaiBuku']) {
    kibTotals[key] = kibRows.reduce((total, row) => total + Number(row[key] ?? 0), 0)
  }

  const total = ctx.assets.length
  const baik = countKondisi(ctx.assets, 'BAIK')
  const rusakRingan = countKondisi(ctx.assets, 'RUSAK_RINGAN')
  const rusakBerat = countKondisi(ctx.assets, 'RUSAK_BERAT')
  const persenBaik = total > 0 ? (baik / total) * 100 : 0

  return dokumenBase(
    ctx,
    defOf('KONDISI'),
    'Rekapitulasi Kondisi Fisik Barang Milik Daerah',
    [filterSkpdEntry(ctx), filterKibEntry(ctx), filterTahunEntry(ctx)],
    [
      { label: 'Kondisi Baik', value: `${formatNumber(baik)} unit`, hint: `${persenBaik.toFixed(1)}% dari total` },
      { label: 'Rusak Ringan', value: `${formatNumber(rusakRingan)} unit` },
      { label: 'Rusak Berat', value: `${formatNumber(rusakBerat)} unit` },
      { label: 'Total Aset', value: `${formatNumber(total)} unit` },
    ],
    [
      {
        title: 'A. Rekapitulasi Kondisi per Pengguna Barang (SKPD)',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '5%' },
          { key: 'skpd', label: 'SKPD', width: '29%' },
          { key: 'baik', label: 'Baik', align: 'center', width: '10%', format: 'number' },
          { key: 'rusakRingan', label: 'Rusak Ringan', align: 'center', width: '12%', format: 'number' },
          { key: 'rusakBerat', label: 'Rusak Berat', align: 'center', width: '12%', format: 'number' },
          { key: 'jumlah', label: 'Jumlah', align: 'center', width: '10%', format: 'number' },
          { key: 'nilai', label: 'Nilai Perolehan (Rp)', align: 'right', width: '22%', format: 'currency' },
        ],
        rows: skpdRows,
        totals: skpdTotals,
      },
      {
        title: 'B. Rekapitulasi Kondisi per Golongan KIB',
        columns: [
          { key: 'kib', label: 'KIB', width: '10%' },
          { key: 'uraian', label: 'Uraian Golongan', width: '30%' },
          { key: 'baik', label: 'Baik', align: 'center', width: '9%', format: 'number' },
          { key: 'rusakRingan', label: 'Rusak Ringan', align: 'center', width: '11%', format: 'number' },
          { key: 'rusakBerat', label: 'Rusak Berat', align: 'center', width: '11%', format: 'number' },
          { key: 'jumlah', label: 'Jumlah', align: 'center', width: '9%', format: 'number' },
          { key: 'nilaiBuku', label: 'Nilai Buku (Rp)', align: 'right', width: '20%', format: 'currency' },
        ],
        rows: kibRows,
        totals: kibTotals,
      },
    ],
    total,
  )
}

/* ─────────────────────────── Opname / sensus ─────────────────────────── */

function buildOpname(ctx: LaporanContext): LaporanDokumen {
  const skpd = selectedSkpd(ctx)
  const tahun = ctx.filter.tahun ?? ''

  const filtered = ctx.opname
    .filter((session) => !skpd || session.skpdNama === skpd.nama)
    .filter((session) => !tahun || session.periode.includes(tahun))
    .sort((a, b) => a.skpdNama.localeCompare(b.skpdNama, 'id'))

  const rows: LaporanRow[] = filtered.map((session, index) => ({
    no: index + 1,
    skpd: session.skpdNama,
    periode: session.periode,
    totalAset: session.totalAset,
    sudahDicek: session.sudahDicek,
    ditemukan: session.ditemukan,
    tidakDitemukan: session.tidakDitemukan,
    selisih: session.selisihNilai,
    status: titleCase(session.status),
    deadline: session.deadline,
  }))

  const totals: LaporanRow = {
    no: '',
    skpd: 'JUMLAH',
    totalAset: filtered.reduce((total, session) => total + session.totalAset, 0),
    sudahDicek: filtered.reduce((total, session) => total + session.sudahDicek, 0),
    ditemukan: filtered.reduce((total, session) => total + session.ditemukan, 0),
    tidakDitemukan: filtered.reduce((total, session) => total + session.tidakDitemukan, 0),
    selisih: filtered.reduce((total, session) => total + session.selisihNilai, 0),
  }

  const totalAset = filtered.reduce((total, session) => total + session.totalAset, 0)
  const sudahDicek = filtered.reduce((total, session) => total + session.sudahDicek, 0)
  const selisih = filtered.reduce((total, session) => total + session.selisihNilai, 0)
  const progress = totalAset > 0 ? (sudahDicek / totalAset) * 100 : 0

  return dokumenBase(
    ctx,
    defOf('OPNAME'),
    'Laporan Pelaksanaan Opname Fisik dan Sensus Barang Milik Daerah',
    [filterSkpdEntry(ctx), { label: 'Tahun Opname', value: tahun ? `Tahun ${tahun}` : 'Semua periode' }],
    [
      { label: 'Total Aset', value: `${formatNumber(totalAset)} unit` },
      { label: 'Sudah Dicek', value: `${formatNumber(sudahDicek)} unit`, hint: `${progress.toFixed(1)}% progres` },
      { label: 'Selisih Nilai', value: formatRupiah(selisih) },
      { label: 'Sesi Opname', value: `${formatNumber(filtered.length)} sesi` },
    ],
    [
      {
        title: 'Rekapitulasi Pelaksanaan Opname Fisik',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'skpd', label: 'SKPD', width: '19%' },
          { key: 'periode', label: 'Periode', width: '11%' },
          { key: 'totalAset', label: 'Total', align: 'center', width: '7%', format: 'number' },
          { key: 'sudahDicek', label: 'Dicek', align: 'center', width: '7%', format: 'number' },
          { key: 'ditemukan', label: 'Ditemukan', align: 'center', width: '8%', format: 'number' },
          { key: 'tidakDitemukan', label: 'Tidak Ditemukan', align: 'center', width: '10%', format: 'number' },
          { key: 'selisih', label: 'Selisih Nilai (Rp)', align: 'right', width: '13%', format: 'currency' },
          { key: 'status', label: 'Status', align: 'center', width: '8%' },
          { key: 'deadline', label: 'Batas Waktu', align: 'center', width: '10%', format: 'date' },
        ],
        rows,
        totals,
      },
    ],
    filtered.length,
  )
}

/* ─────────────────── Pemanfaatan & penghapusan aset ─────────────────── */

const inPeriod = (start: string, end: string, filter: LaporanFilter): boolean => {
  if (filter.tahun && new Date(start).getFullYear() !== Number(filter.tahun)) return false
  if (filter.dari && end.slice(0, 10) < filter.dari) return false
  if (filter.sampai && start.slice(0, 10) > filter.sampai) return false
  return true
}

function buildPemanfaatanPenghapusan(ctx: LaporanContext): LaporanDokumen {
  const skpd = selectedSkpd(ctx)

  const utilizations = ctx.utilizations
    .filter((item) => inPeriod(item.periodeMulai, item.periodeSelesai, ctx.filter))
    .sort((a, b) => b.periodeMulai.localeCompare(a.periodeMulai))

  const disposals = ctx.disposals
    .filter((item) => !skpd || item.skpdNama === skpd.nama)
    .filter((item) => inPeriod(item.tanggalUsulan, item.tanggalUsulan, ctx.filter))
    .sort((a, b) => b.tanggalUsulan.localeCompare(a.tanggalUsulan))

  const pemanfaatanRows: LaporanRow[] = utilizations.map((item, index) => ({
    no: index + 1,
    nomor: item.nomor,
    bentuk: BENTUK_LABEL[item.bentuk] ?? item.bentuk,
    objek: item.objek,
    mitra: item.mitra,
    nilai: item.nilai,
    mulai: item.periodeMulai,
    selesai: item.periodeSelesai,
    status: titleCase(item.status),
  }))

  const penghapusanRows: LaporanRow[] = disposals.map((item, index) => ({
    no: index + 1,
    nomor: item.nomor,
    aset: item.asetNama,
    kodeRegister: item.kodeRegister,
    skpd: item.skpdNama,
    cara: CARA_HAPUS_LABEL[item.cara] ?? item.cara,
    nilaiBuku: item.nilaiBuku,
    nilaiJual: item.nilaiJual,
    status: titleCase(item.status),
    tanggal: item.tanggalUsulan,
  }))

  const totalPemanfaatan = utilizations.reduce((total, item) => total + item.nilai, 0)
  const totalBukuHapus = disposals.reduce((total, item) => total + item.nilaiBuku, 0)
  const totalJual = disposals.reduce((total, item) => total + Number(item.nilaiJual ?? 0), 0)

  return dokumenBase(
    ctx,
    defOf('PEMANFAATAN_PENGHAPUSAN'),
    'Laporan Pemanfaatan dan Penghapusan Barang Milik Daerah',
    [filterSkpdEntry(ctx), filterTahunEntry(ctx), filterRentangEntry(ctx)],
    [
      { label: 'Perjanjian Pemanfaatan', value: `${formatNumber(utilizations.length)} perjanjian`, hint: formatRupiah(totalPemanfaatan) },
      { label: 'Nilai Pemanfaatan', value: formatRupiah(totalPemanfaatan) },
      { label: 'Usulan Penghapusan', value: `${formatNumber(disposals.length)} usulan` },
      { label: 'Nilai Buku Dihapus', value: formatRupiah(totalBukuHapus), hint: `Nilai jual ${formatRupiah(totalJual)}` },
    ],
    [
      {
        title: 'A. Perjanjian Pemanfaatan BMD',
        note: skpd
          ? 'Filter SKPD hanya berlaku pada tabel penghapusan karena data pemanfaatan belum menyimpan atribut SKPD.'
          : undefined,
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'nomor', label: 'Nomor', width: '11%' },
          { key: 'bentuk', label: 'Bentuk', width: '12%' },
          { key: 'objek', label: 'Objek', width: '16%' },
          { key: 'mitra', label: 'Mitra', width: '14%' },
          { key: 'nilai', label: 'Nilai (Rp)', align: 'right', width: '12%', format: 'currency' },
          { key: 'mulai', label: 'Mulai', align: 'center', width: '8%', format: 'date' },
          { key: 'selesai', label: 'Selesai', align: 'center', width: '8%', format: 'date' },
          { key: 'status', label: 'Status', align: 'center', width: '8%' },
        ],
        rows: pemanfaatanRows,
        totals: { no: '', nomor: 'JUMLAH', nilai: totalPemanfaatan },
        emptyText: 'Tidak ada perjanjian pemanfaatan pada filter ini.',
      },
      {
        title: 'B. Usulan Penghapusan BMD',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'nomor', label: 'Nomor', width: '10%' },
          { key: 'aset', label: 'Nama Aset', width: '18%' },
          { key: 'kodeRegister', label: 'Kode Register', width: '13%' },
          { key: 'skpd', label: 'SKPD', width: '12%' },
          { key: 'cara', label: 'Cara', width: '9%' },
          { key: 'nilaiBuku', label: 'Nilai Buku', align: 'right', width: '10%', format: 'currency' },
          { key: 'nilaiJual', label: 'Nilai Jual', align: 'right', width: '9%', format: 'currency' },
          { key: 'status', label: 'Status', align: 'center', width: '7%' },
          { key: 'tanggal', label: 'Tanggal', align: 'center', width: '8%', format: 'date' },
        ],
        rows: penghapusanRows,
        totals: { no: '', nomor: 'JUMLAH', nilaiBuku: totalBukuHapus, nilaiJual: totalJual },
        emptyText: 'Tidak ada usulan penghapusan pada filter ini.',
      },
    ],
    utilizations.length + disposals.length,
  )
}

/* ───────────────────── Penyusutan Aset ───────────────────── */

function buildPenyusutan(ctx: LaporanContext): LaporanDokumen {
  const { skpdId, tahunDari, tahunSampai } = ctx.filter

  let assets = ctx.assets.filter((asset) => {
    if (skpdId && asset.skpdId !== skpdId) return false
    // Pasal 24: aset bersejarah tidak disajikan di neraca, jadi tidak disusutkan.
    if (posAset(asset) === 'SEJARAH') return false
    if (tahunDari || tahunSampai) {
      const tahun = new Date(asset.tanggalPerolehan).getFullYear()
      const dari = tahunDari ? Number(tahunDari) : 0
      const sampai = tahunSampai ? Number(tahunSampai) : 9999
      return tahun >= dari && tahun <= sampai
    }
    return true
  })

  // Urutkan berdasarkan tanggal perolehan lalu kode register
  assets = assets.sort((a, b) => {
    const ta = new Date(a.tanggalPerolehan).getTime()
    const tb = new Date(b.tanggalPerolehan).getTime()
    if (ta !== tb) return ta - tb
    return String(a.kodeRegister).localeCompare(String(b.kodeRegister), 'id')
  })

  const rows: LaporanRow[] = assets.map((asset, index) => {
    const umur = asset.umurEkonomis > 0 ? asset.umurEkonomis : 1
    const penyusutanTahunan = asset.nilaiPerolehan / umur
    const akumulasi = Number(asset.akumulasiPenyusutan ?? 0)
    const nilaiBuku = Math.max(0, asset.nilaiPerolehan - akumulasi)
    return {
      no: index + 1,
      kodeRegister: asset.kodeRegister,
      nama: asset.nama,
      kib: posKode(posAset(asset)),
      skpd: asset.skpdNama,
      tanggalPerolehan: formatDate(asset.tanggalPerolehan, 'short'),
      nilaiPerolehan: asset.nilaiPerolehan,
      umurEkonomis: umur,
      penyusutanTahunan,
      akumulasiPenyusutan: akumulasi,
      nilaiBuku,
      masaManfaatSisa: asset.masaManfaatSisa > 0 ? asset.masaManfaatSisa : 0,
      kondisi: asset.kondisi ? KONDISI_LABEL[asset.kondisi] : '-',
    }
  })

  const totalNilai = rows.reduce((t, r) => t + Number(r.nilaiPerolehan ?? 0), 0)
  const totalPenyusutanTahunan = rows.reduce((t, r) => t + Number(r.penyusutanTahunan ?? 0), 0)
  const totalAkumulasi = rows.reduce((t, r) => t + Number(r.akumulasiPenyusutan ?? 0), 0)
  const totalBuku = rows.reduce((t, r) => t + Number(r.nilaiBuku ?? 0), 0)
  const totalUmurSisa = rows.reduce((t, r) => t + Number(r.masaManfaatSisa ?? 0), 0)

  // Ringkasan penyusutan per tahun perolehan
  const perTahun = new Map<number, { jumlah: number; nilai: number; penyusutan: number }>()
  for (const asset of assets) {
    const tahun = new Date(asset.tanggalPerolehan).getFullYear()
    const umur = asset.umurEkonomis > 0 ? asset.umurEkonomis : 1
    const penyusutan = asset.nilaiPerolehan / umur
    const cur = perTahun.get(tahun) ?? { jumlah: 0, nilai: 0, penyusutan: 0 }
    cur.jumlah += 1
    cur.nilai += asset.nilaiPerolehan
    cur.penyusutan += penyusutan
    perTahun.set(tahun, cur)
  }

  const yearlyRows: LaporanRow[] = [...perTahun.entries()]
    .sort(([ta], [tb]) => ta - tb)
    .map(([tahun, data], index) => ({
      no: index + 1,
      tahun,
      jumlah: data.jumlah,
      nilaiPerolehan: data.nilai,
      penyusutanTahunan: data.penyusutan,
    }))

  const yearlyTotals: LaporanRow = { no: '', tahun: '', jumlah: 'JUMLAH' }
  yearlyTotals.nilaiPerolehan = yearlyRows.reduce((t, r) => t + Number(r.nilaiPerolehan ?? 0), 0)
  yearlyTotals.penyusutanTahunan = yearlyRows.reduce(
    (t, r) => t + Number(r.penyusutanTahunan ?? 0),
    0,
  )

  const filterEntries: { label: string; value: string }[] = [
    filterSkpdEntry(ctx),
    filterKibEntry(ctx),
    filterTahunRangeEntry(ctx),
  ]

  return dokumenBase(
    ctx,
    defOf('PENYUSUTAN'),
    'Jadwal Penyusutan dan Nilai Buku Aset Tetap per Tahun Perolehan',
    filterEntries,
    [
      { label: 'Jumlah Aset', value: `${formatNumber(rows.length)} unit` },
      { label: 'Nilai Perolehan', value: formatRupiah(totalNilai) },
      { label: 'Penyusutan per Tahun', value: formatRupiah(totalPenyusutanTahunan) },
      { label: 'Akumulasi Penyusutan', value: formatRupiah(totalAkumulasi) },
      { label: 'Nilai Buku', value: formatRupiah(totalBuku) },
      { label: 'Masa Manfaat Sisa (total)', value: `${formatNumber(totalUmurSisa)} tahun` },
    ],
    [
      {
        title: 'A. Rincian Penyusutan per Aset',
        note: 'Penyusutan dihitung dengan metode garis lurus (nilai perolehan ÷ umur ekonomis).',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'kodeRegister', label: 'Kode Register', width: '13%' },
          { key: 'nama', label: 'Nama Aset', width: '18%' },
          { key: 'kib', label: 'KIB', align: 'center', width: '6%' },
          { key: 'skpd', label: 'SKPD', width: '14%' },
          { key: 'tanggalPerolehan', label: 'Tgl. Perolehan', align: 'center', width: '9%', format: 'date' },
          { key: 'nilaiPerolehan', label: 'Nilai Perolehan', align: 'right', width: '11%', format: 'currency' },
          { key: 'umurEkonomis', label: 'Umur Ekonomis', align: 'center', width: '8%', format: 'number' },
          { key: 'penyusutanTahunan', label: 'Penyusutan/Tahun', align: 'right', width: '11%', format: 'currency' },
          { key: 'akumulasiPenyusutan', label: 'Akumulasi Penyusutan', align: 'right', width: '11%', format: 'currency' },
          { key: 'nilaiBuku', label: 'Nilai Buku', align: 'right', width: '11%', format: 'currency' },
          { key: 'masaManfaatSisa', label: 'Masa Manfaat Sisa', align: 'center', width: '9%', format: 'number' },
          { key: 'kondisi', label: 'Kondisi', align: 'center', width: '9%' },
        ],
        rows,
        totals: {
          no: '',
          kodeRegister: '',
          nama: 'JUMLAH',
          nilaiPerolehan: totalNilai,
          penyusutanTahunan: totalPenyusutanTahunan,
          akumulasiPenyusutan: totalAkumulasi,
          nilaiBuku: totalBuku,
          masaManfaatSisa: totalUmurSisa,
        },
        emptyText: 'Tidak ada aset pada rentang tahun perolehan yang dipilih.',
      },
      {
        title: 'B. Ringkasan Penyusutan per Tahun Perolehan',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'tahun', label: 'Tahun Perolehan', align: 'center', width: '14%', format: 'number' },
          { key: 'jumlah', label: 'Jumlah Aset', align: 'center', width: '12%', format: 'number' },
          { key: 'nilaiPerolehan', label: 'Nilai Perolehan', align: 'right', width: '18%', format: 'currency' },
          { key: 'penyusutanTahunan', label: 'Penyusutan per Tahun', align: 'right', width: '18%', format: 'currency' },
        ],
        rows: yearlyRows,
        totals: yearlyTotals,
        emptyText: 'Tidak ada data ringkasan per tahun.',
      },
    ],
    rows.length + yearlyRows.length,
  )
}

/* ───────────────────── Pemeliharaan Barang ───────────────────── */

function buildPemeliharaan(ctx: LaporanContext): LaporanDokumen {
  const skpd = selectedSkpd(ctx)
  const { dari = '', sampai = '' } = ctx.filter

  const items = ctx.maintenance
    .filter((item) => !skpd || item.skpdNama === skpd.nama)
    .filter((item) => !dari || item.tanggalMulai.slice(0, 10) >= dari)
    .filter((item) => !sampai || item.tanggalMulai.slice(0, 10) <= sampai)
    .sort((a, b) => b.tanggalMulai.localeCompare(a.tanggalMulai))

  const JENIS_LABEL: Record<Maintenance['jenis'], string> = {
    BERKALA: 'Berkala',
    PERBAIKAN: 'Perbaikan',
    REHABILITASI: 'Rehabilitasi',
  }

  const STATUS_LABEL: Record<Maintenance['status'], string> = {
    DIRENCANAKAN: 'Direncanakan',
    BERJALAN: 'Berjalan',
    SELESAI: 'Selesai',
    GAGAL: 'Gagal',
  }

  const rows: LaporanRow[] = items.map((item, index) => ({
    no: index + 1,
    nomor: item.nomor,
    kodeRegister: item.kodeRegister,
    namaAset: item.asetNama,
    jenis: JENIS_LABEL[item.jenis] ?? item.jenis,
    pelaksana: item.pelaksana,
    biaya: item.biaya,
    tanggalMulai: item.tanggalMulai,
    tanggalSelesai: item.tanggalSelesai ?? '-',
    kondisiSetelah: item.kondisiSetelah ? KONDISI_LABEL[item.kondisiSetelah] : '-',
    nilaiTambahan: item.nilaiTambahan ?? 0,
    umurTambahan: item.umurTambahan ?? 0,
    status: STATUS_LABEL[item.status] ?? item.status,
    workflowStatus: item.workflowStatus,
  }))

  const totalBiaya = items.reduce((total, item) => total + item.biaya, 0)
  const totalNilaiTambahan = items.reduce((total, item) => total + Number(item.nilaiTambahan ?? 0), 0)
  const selesai = items.filter((item) => item.status === 'SELESAI').length

  return dokumenBase(
    ctx,
    defOf('PEMELIHARAAN'),
    'Laporan Pemeliharaan, Perbaikan, dan Rehabilitasi Barang Milik Daerah',
    [filterSkpdEntry(ctx), filterRentangEntry(ctx)],
    [
      { label: 'Jumlah Pekerjaan', value: `${formatNumber(items.length)} pekerjaan` },
      { label: 'Total Biaya', value: formatRupiah(totalBiaya) },
      { label: 'Selesai', value: `${formatNumber(selesai)} pekerjaan` },
      { label: 'Nilai Tambahan Aset', value: formatRupiah(totalNilaiTambahan) },
    ],
    [
      {
        title: 'Rekapitulasi Pemeliharaan BMD',
        columns: [
          { key: 'no', label: 'No.', align: 'center', width: '4%' },
          { key: 'nomor', label: 'Nomor', width: '11%' },
          { key: 'kodeRegister', label: 'Kode Register', width: '13%' },
          { key: 'namaAset', label: 'Nama Aset', width: '18%' },
          { key: 'jenis', label: 'Jenis', align: 'center', width: '10%' },
          { key: 'pelaksana', label: 'Pelaksana', width: '14%' },
          { key: 'biaya', label: 'Biaya (Rp)', align: 'right', width: '12%', format: 'currency' },
          { key: 'tanggalMulai', label: 'Tgl Mulai', align: 'center', width: '9%', format: 'date' },
          { key: 'tanggalSelesai', label: 'Tgl Selesai', align: 'center', width: '9%', format: 'date' },
          { key: 'kondisiSetelah', label: 'Kondisi Setelah', align: 'center', width: '10%' },
          { key: 'nilaiTambahan', label: 'Nilai Tambahan', align: 'right', width: '11%', format: 'currency' },
          { key: 'umurTambahan', label: 'Umur Tambahan', align: 'center', width: '9%', format: 'number' },
          { key: 'status', label: 'Status', align: 'center', width: '8%' },
          { key: 'workflowStatus', label: 'Status Alur Kerja', align: 'center', width: '11%' },
        ],
        rows,
        totals: { no: '', nomor: 'JUMLAH', biaya: totalBiaya, nilaiTambahan: totalNilaiTambahan },
        emptyText: 'Tidak ada data pemeliharaan pada filter ini.',
      },
    ],
    items.length,
  )
}

export function buildLaporan(jenis: LaporanJenis, input: LaporanContext): LaporanDokumen {
  const { kib } = input.filter
  const ctx = kib ? { ...input, assets: input.assets.filter((asset) => posAset(asset) === kib) } : input
  switch (jenis) {
    case 'PEMELIHARAAN':
      return buildPemeliharaan(ctx)
    case 'KIB':
      return buildKib(ctx)
    case 'MUTASI':
      return buildMutasi(ctx)
    case 'KONDISI':
      return buildKondisi(ctx)
    case 'OPNAME':
      return buildOpname(ctx)
    case 'PEMANFAATAN_PENGHAPUSAN':
      return buildPemanfaatanPenghapusan(ctx)
    case 'PENYUSUTAN':
      return buildPenyusutan(ctx)
    case 'REKAP_BMD':
    default:
      return buildRekap(ctx)
  }
}

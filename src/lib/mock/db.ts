  /**
 * Basis data demo in-memory.
 * Digunakan saat VITE_USE_MOCK=true sehingga frontend bisa diuji
 * lengkap tanpa backend Spring Boot.
 */
import type {
  AppUser,
  Asset,
  AssetDocument,
  AssetMutation,
  DashboardAlert,
  DashboardSummary,
  Disposal,
  CaraPerolehan,
  FundingSource,
  KibCode,
  KomptabilitasConfig,
  Location,
  Maintenance,
  NilaiKomponen,
  Procurement,
  RkbmdItem,
  Skpd,
  UnitOrganisasi,
  Utilization,
  WorkflowHistoryEntry,
  WorkflowStatus,
  KodefikasiBarang,
} from '$lib/types'
import type { PosAset } from '$lib/types'
import { POS_NON_KIB_LABEL, posAset } from '$lib/reklasifikasi'
import { KIB_REF } from '$lib/types'
import { segarkanPenyusutan } from '$lib/penyusutan'
import { halanganPemeliharaan } from '$lib/rkbmd'
import { kibDariKode } from '$lib/reklasifikasi'
import { hitungTambahanUmur } from '$lib/pemeliharaan'
import { DEFAULT_KOMPTABILITAS_CONFIG, klasifikasiKomptabilitas } from '$lib/utils/komptabilitas'
import { mulberry32, pembuatAset } from './aset-contoh'
import { UKURAN_DATA, bacaUkuranData, laporKemajuan } from './dataset'

/* ------------ Dashboard ------------ */

const rnd = mulberry32(20_211_213)
const pick = <T>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]
const int = (min: number, max: number) => Math.floor(rnd() * (max - min + 1)) + min
const money = (min: number, max: number) => Math.round((rnd() * (max - min) + min) / 1000) * 1000

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString()
const yearsAgo = (n: number) => Date.now() - n * 365.25 * 24 * 3600 * 1000
const hoursAgo = (n: number) => new Date(Date.now() - n * 3600 * 1000).toISOString()

const plusHours = (value: string, hours: number) =>
  new Date(new Date(value).getTime() + hours * 3600 * 1000).toISOString()

/** Riwayat alur kerja awal agar setiap tahap dapat didemokan tanpa aksi manual. */
const seedWorkflowHistory = (
  status: WorkflowStatus,
  submittedAt: string,
  pengaju: string,
  catatan?: string,
): WorkflowHistoryEntry[] => {
  const entries: WorkflowHistoryEntry[] = []
  if (status === 'DRAFT') return entries

  const push = (
    aksi: WorkflowHistoryEntry['aksi'],
    dari: WorkflowStatus | null,
    ke: WorkflowStatus,
    at: string,
    oleh: string,
    role: WorkflowHistoryEntry['role'],
    note?: string,
  ) => {
    entries.push({
      id: `hist-${ke}-${entries.length}-${submittedAt.slice(0, 10)}`,
      at,
      oleh,
      role,
      aksi,
      dari,
      ke,
      catatan: note,
    })
  }

  push('AJUKAN', 'DRAFT', 'DIAJUKAN', submittedAt, pengaju, 'PENGURUS_BARANG')

  if (['DIVERIFIKASI', 'DISETUJUI', 'SELESAI', 'DITOLAK'].includes(status)) {
    push(
      'VERIFIKASI',
      'DIAJUKAN',
      'DIVERIFIKASI',
      plusHours(submittedAt, 6),
      'Hj. Nurhayati, S.E., M.Ak.',
      'ADMIN_BMD',
    )
  }

  if (status === 'DITOLAK') {
    push(
      'TOLAK',
      'DIVERIFIKASI',
      'DITOLAK',
      plusHours(submittedAt, 30),
      'Hj. Nurhayati, S.E., M.Ak.',
      'ADMIN_BMD',
      catatan ?? 'Dokumen pendukung belum lengkap.',
    )
  }

  if (status === 'DISETUJUI' || status === 'SELESAI') {
    push(
      'SETUJUI',
      'DIVERIFIKASI',
      'DISETUJUI',
      plusHours(submittedAt, 36),
      'Ir. Bambang Sutrisno',
      'KEPALA_SKPD',
    )
  }

  if (status === 'SELESAI') {
    push(
      'SELESAIKAN',
      'DISETUJUI',
      'SELESAI',
      plusHours(submittedAt, 96),
      'Administrator BMD',
      'ADMIN_BMD',
    )
  }

  return entries
}

/* ─────────────────── Konfigurasi komptabilitas ─────────────────── */

export const komptabilitasConfig: KomptabilitasConfig = {
  ...DEFAULT_KOMPTABILITAS_CONFIG,
  aturan: { ...DEFAULT_KOMPTABILITAS_CONFIG.aturan },
  pemeliharaanMatriks: structuredClone(DEFAULT_KOMPTABILITAS_CONFIG.pemeliharaanMatriks),
}

/** Membagi nilai perolehan contoh menjadi komponen biaya yang konsisten. */
export const pecahKomponen = (total: number): NilaiKomponen => {
  const pengiriman = Math.round(total * 0.03)
  const penyiapan = Math.round(total * 0.02)
  const pengujian = Math.round(total * 0.01)
  const profesional = Math.round(total * 0.015)
  const administrasi = Math.round(total * 0.005)
  const lainnya = 0
  const hargaBeli = Math.max(
    0,
    total - pengiriman - penyiapan - pengujian - profesional - administrasi - lainnya,
  )
  return { hargaBeli, pengiriman, penyiapan, pengujian, profesional, administrasi, lainnya }
}

/* ─────────────────────────── Master SKPD ─────────────────────────── */

export const skpdList: Skpd[] = [
  ['01.01.01', 'Dinas Pendidikan', 'DISDIK', 'Drs. H. Ahmad Fauzi, M.Pd.'],
  ['01.02.01', 'Dinas Kesehatan', 'DINKES', 'dr. Hj. Siti Rahmawati, M.Kes.'],
  ['01.03.01', 'Dinas Pekerjaan Umum dan Penataan Ruang', 'DPUPR', 'Ir. Bambang Sutrisno, M.T.'],
  ['01.06.01', 'Dinas Sosial', 'DINSOS', 'Drs. Agus Salim, M.Si.'],
  ['04.01.01', 'Sekretariat Daerah', 'SETDA', 'Drs. H. Mulyadi, M.M.'],
  ['04.02.01', 'Badan Pengelolaan Keuangan dan Aset Daerah', 'BPKAD', 'Hj. Nurhayati, S.E., M.Ak.'],
  ['02.09.01', 'Dinas Perhubungan', 'DISHUB', 'Ir. Hendra Wijaya'],
  ['02.05.01', 'Dinas Lingkungan Hidup', 'DLH', 'Dewi Kartika, S.T., M.Sc.'],
  ['01.05.01', 'Satuan Polisi Pamong Praja', 'SATPOLPP', 'Drs. Sugiyanto, M.H.'],
  ['02.10.01', 'Dinas Komunikasi dan Informatika', 'DISKOMINFO', 'Rizky Pratama, S.Kom., M.T.'],
].map(([kode, nama, singkatan, kepala], i) => ({
  id: `skpd-${String(i + 1).padStart(2, '0')}`,
  parentId: `org-${kode.slice(0, 5)}`,
  kode,
  nama,
  singkatan,
  kepala,
  pengurusBarang: pick([
    'Budi Santoso, S.E.',
    'Sri Wahyuni, S.Sos.',
    'Dedi Kurniawan, S.Kom.',
    'Rina Marlina, A.Md.',
    'Joko Susilo, S.H.',
  ]),
  jumlahAset: 0,
  nilaiAset: 0,
  aktif: true,
}))

/** Level di luar SKPD. Nama urusan dan bidang adalah contoh; daftar resmi dimasukkan lewat impor. */
export const unitOrganisasi: UnitOrganisasi[] = [
  ['01', 'Urusan Wajib Pelayanan Dasar'],
  ['02', 'Urusan Wajib Non Pelayanan Dasar'],
  ['04', 'Unsur Penunjang'],
  ['01.01', 'Pendidikan'],
  ['01.02', 'Kesehatan'],
  ['01.03', 'Pekerjaan Umum dan Penataan Ruang'],
  ['01.05', 'Ketenteraman, Ketertiban Umum, dan Pelindungan Masyarakat'],
  ['01.06', 'Sosial'],
  ['02.05', 'Lingkungan Hidup'],
  ['02.09', 'Perhubungan'],
  ['02.10', 'Komunikasi dan Informatika'],
  ['04.01', 'Sekretariat Daerah'],
  ['04.02', 'Keuangan dan Aset'],
].map(([kode, nama]) => ({
  id: `org-${kode}`,
  kode,
  nama,
  level: kode.length === 2 ? 'URUSAN' : 'BIDANG',
  parentId: kode.length === 2 ? null : `org-${kode.slice(0, 2)}`,
  aktif: true,
}))

const unitBaru = (kode: string, nama: string, parentId: string, level: 'KUASA' | 'SUB_KUASA'): string => {
  unitOrganisasi.push({ id: `org-${kode}`, kode, nama, level, parentId, aktif: true })
  return `org-${kode}`
}

/* ─────────────────────────── Lokasi ─────────────────────────── */

const gedungNames = [
  'Gedung A', 'Gedung B', 'Gedung Utama', 'Kantor Induk', 'Gudang Aset',
  'Ruang Rapat', 'Aula Serbaguna', 'Ruang Pelayanan',
]

export const locations: Location[] = skpdList.flatMap((skpd, i) => {
  const count = i % 3 === 0 ? 3 : 2
  return Array.from({ length: count }, (_, j) => ({
    id: `loc-${String(i * 3 + j + 1).padStart(3, '0')}`,
    nama: `${gedungNames[(i + j) % gedungNames.length]} ${skpd.singkatan}`,
    alamat: `Jl. Merdeka No. ${10 + i * 3}, Kecamatan Kota, Kabupaten Sejahtera`,
    skpdNama: skpd.nama,
    // Lokasi pertama adalah kantor pengguna barang; sisanya unit kuasa pengguna.
    ...(j === 0
      ? { kodeKuasa: '00000', kodeSubKuasa: '00000' }
      : (() => {
          const kode = `${skpd.kode}.${String(j).padStart(5, '0')}`
          const unitNama = `${j === 1 ? 'Bidang Umum' : 'UPTD'} ${skpd.singkatan}`
          return { unitId: unitBaru(kode, unitNama, skpd.id, 'KUASA'), unitNama, kodeKuasa: kode.slice(-5), kodeSubKuasa: '00000' }
        })()),
    jenis: j === 0 ? 'GEDUNG' : j === 1 ? 'RUANGAN' : 'GUDANG',
    luas: int(24, 1200),
  }))
})

unitBaru(`${skpdList[0].kode}.00001.00001`, 'SMP Negeri 1', `org-${skpdList[0].kode}.00001`, 'SUB_KUASA')

/* Harus di atas pembuatan aset: kode rekening aset contoh dibaca dari daftar ini. */
export const kodefikasiBarang: KodefikasiBarang[] = [
  { id: 'kfb-00083', kode: '1.5.4', nama: 'Aset Lain-lain', level: 'KELOMPOK', parentId: 'kfb-00080', path: '1.5/1.5.4', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00084', kode: '1.5.4.01', nama: 'Aset Lain-lain', level: 'JENIS', parentId: 'kfb-00083', path: '1.5/1.5.4/1.5.4.01', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00091', kode: '1.3.4.01', nama: 'Jalan dan Jembatan', level: 'JENIS', parentId: 'kfb-00013', path: '1.3/1.3.4/1.3.4.01', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00092', kode: '1.3.4.02', nama: 'Bangunan Air', level: 'JENIS', parentId: 'kfb-00013', path: '1.3/1.3.4/1.3.4.02', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00093', kode: '1.3.4.03', nama: 'Instalasi', level: 'JENIS', parentId: 'kfb-00013', path: '1.3/1.3.4/1.3.4.03', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00094', kode: '1.3.4.04', nama: 'Jaringan', level: 'JENIS', parentId: 'kfb-00013', path: '1.3/1.3.4/1.3.4.04', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00015', kode: '1.3.6', nama: 'Konstruksi Dalam Pengerjaan', level: 'KELOMPOK', parentId: 'kfb-00001', path: '1.3/1.3.6', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00095', kode: '1.3.6.01', nama: 'Konstruksi Dalam Pengerjaan', level: 'JENIS', parentId: 'kfb-00015', path: '1.3/1.3.6/1.3.6.01', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00070', kode: '1.3.5', nama: 'Aset Tetap Lainnya', level: 'KELOMPOK', parentId: 'kfb-00001', path: '1.3/1.3.5', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00071', kode: '1.3.5.01', nama: 'Bahan Perpustakaan', level: 'JENIS', parentId: 'kfb-00070', path: '1.3/1.3.5/1.3.5.01', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00072', kode: '1.3.5.02', nama: 'Barang Bercorak Kesenian dan Olahraga', level: 'JENIS', parentId: 'kfb-00070', path: '1.3/1.3.5/1.3.5.02', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00080', kode: '1.5', nama: 'Aset Lainnya', level: 'AKUN', parentId: null, path: '1.5', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00081', kode: '1.5.3', nama: 'Aset Tak Berwujud', level: 'KELOMPOK', parentId: 'kfb-00080', path: '1.5/1.5.3', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00082', kode: '1.5.3.01', nama: 'Lisensi dan Perangkat Lunak', level: 'JENIS', parentId: 'kfb-00081', path: '1.5/1.5.3/1.5.3.01', isLeaf: true, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 1: AKUN */
  { id: 'kfb-00001', kode: '1.3', nama: 'Aset Tetap', level: 'AKUN', parentId: null, path: '1.3', isLeaf: false, uraian: 'Barang milik daerah untuk keperluan lebih dari satu tahun.', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00002', kode: '1.4', nama: 'Aset Tetap Lainnya', level: 'AKUN', parentId: null, path: '1.4', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 2: KELOMPOK */
  { id: 'kfb-00010', kode: '1.3.1', nama: 'Tanah', level: 'KELOMPOK', parentId: 'kfb-00001', path: '1.3/1.3.1', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00011', kode: '1.3.2', nama: 'Peralatan dan Mesin', level: 'KELOMPOK', parentId: 'kfb-00001', path: '1.3/1.3.2', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00012', kode: '1.3.3', nama: 'Gedung dan Bangunan', level: 'KELOMPOK', parentId: 'kfb-00001', path: '1.3/1.3.3', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00013', kode: '1.3.4', nama: 'Jalan, Jaringan, dan Irigasi', level: 'KELOMPOK', parentId: 'kfb-00001', path: '1.3/1.3.4', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00014', kode: '1.4.1', nama: 'Aset Tetap Lainnya', level: 'KELOMPOK', parentId: 'kfb-00002', path: '1.4/1.4.1', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 3: JENIS */
  { id: 'kfb-00020', kode: '1.3.2.01', nama: 'Peralatan Kantor', level: 'JENIS', parentId: 'kfb-00011', path: '1.3/1.3.2/1.3.2.01', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00021', kode: '1.3.2.02', nama: 'Peralatan Komputer', level: 'JENIS', parentId: 'kfb-00011', path: '1.3/1.3.2/1.3.2.02', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00022', kode: '1.3.2.03', nama: 'Mesin Industri', level: 'JENIS', parentId: 'kfb-00011', path: '1.3/1.3.2/1.3.2.03', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00023', kode: '1.3.2.04', nama: 'Kendaraan', level: 'JENIS', parentId: 'kfb-00011', path: '1.3/1.3.2/1.3.2.04', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00024', kode: '1.3.3.01', nama: 'Gedung Kantor', level: 'JENIS', parentId: 'kfb-00012', path: '1.3/1.3.3/1.3.3.01', isLeaf: false, aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 4: OBJEK */
  { id: 'kfb-00030', kode: '1.3.2.02.01', nama: 'Komputer dan Laptop', level: 'OBJEK', parentId: 'kfb-00021', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00031', kode: '1.3.2.02.02', nama: 'Printer dan Scanner', level: 'OBJEK', parentId: 'kfb-00021', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.02', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00032', kode: '1.3.2.02.03', nama: 'Jaringan dan Server', level: 'OBJEK', parentId: 'kfb-00021', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.03', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00033', kode: '1.3.2.01.01', nama: 'Meja Kursi Kantor', level: 'OBJEK', parentId: 'kfb-00020', path: '1.3/1.3.2/1.3.2.01/1.3.2.01.01', isLeaf: false, satuan: 'Buah', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00034', kode: '1.3.3.01.01', nama: 'Gedung Pemerintahan', level: 'OBJEK', parentId: 'kfb-00024', path: '1.3/1.3.3/1.3.3.01/1.3.3.01.01', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 5: RINCIAN OBJEK */
  { id: 'kfb-00040', kode: '1.3.2.02.01.01', nama: 'Laptop', level: 'RINCIAN_OBJEK', parentId: 'kfb-00030', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01/1.3.2.02.01.01', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00041', kode: '1.3.2.02.01.02', nama: 'Desktop PC', level: 'RINCIAN_OBJEK', parentId: 'kfb-00030', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01/1.3.2.02.01.02', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00042', kode: '1.3.2.02.02.01', nama: 'Printer Laser', level: 'RINCIAN_OBJEK', parentId: 'kfb-00031', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.02/1.3.2.02.02.01', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 6: SUB RINCIAN OBJEK */
  { id: 'kfb-00050', kode: '1.3.2.02.01.01.01', nama: 'Laptop Spec Tinggi', level: 'SUB_RINCIAN_OBJEK', parentId: 'kfb-00040', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01/1.3.2.02.01.01/1.3.2.02.01.01.01', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00051', kode: '1.3.2.02.01.01.02', nama: 'Laptop Standar', level: 'SUB_RINCIAN_OBJEK', parentId: 'kfb-00040', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01/1.3.2.02.01.01/1.3.2.02.01.01.02', isLeaf: false, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  /* Level 7: SUB-SUB RINCIAN OBJEK */
  { id: 'kfb-00060', kode: '1.3.2.02.01.01.01.01', nama: 'Laptop Gaming', level: 'SUB_SUB_RINCIAN_OBJEK', parentId: 'kfb-00050', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01/1.3.2.02.01.01/1.3.2.02.01.01.01/1.3.2.02.01.01.01.01', isLeaf: true, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' },
  { id: 'kfb-00061', kode: '1.3.2.02.01.01.01.02', nama: 'Laptop Workstation', level: 'SUB_SUB_RINCIAN_OBJEK', parentId: 'kfb-00050', path: '1.3/1.3.2/1.3.2.02/1.3.2.02.01/1.3.2.02.01.01/1.3.2.02.01.01.01/1.3.2.02.01.01.01.02', isLeaf: true, satuan: 'Unit', aktif: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), createdBy: 'Sistem' }
]

/* ─────────────────────────── Aset contoh ─────────────────────────── */

const ukuranData = bacaUkuranData()
const JUMLAH_ASET = UKURAN_DATA[ukuranData].jumlah
const masif = ukuranData === 'masif'

/** Data masif memakai banyak ruangan agar satu KIR tetap berukuran wajar. */
const ruangan = masif
  ? Array.from({ length: 120 }, (_, i) => `Ruang ${Math.floor(i / 30) + 1}${String((i % 30) + 1).padStart(2, '0')}`)
  : ['Ruang 101', 'Ruang 102', 'Ruang 201', 'Ruang 202', 'Gudang', 'Lobi', 'Ruang Server']

const buatAsetContoh = pembuatAset({
  jumlah: JUMLAH_ASET,
  skpd: skpdList,
  lokasi: locations,
  kodefikasi: kodefikasiBarang,
  ruangan,
  komptabilitas: (kib, nilai) => klasifikasiKomptabilitas(kib, nilai, komptabilitasConfig),
})

export const assets: Asset[] = []

// Dibuat per potongan dengan jeda agar layar tetap bisa menampilkan kemajuan.
const POTONGAN = 25_000
while (assets.length < JUMLAH_ASET) {
  const batas = Math.min(JUMLAH_ASET, assets.length + POTONGAN)
  while (assets.length < batas) assets.push(buatAsetContoh(assets.length))
  if (JUMLAH_ASET > POTONGAN) {
    laporKemajuan((assets.length / JUMLAH_ASET) * 0.9)
    await new Promise((resolve) => setTimeout(resolve))
  }
}

const masihAda = (a: Asset) => a.status !== 'DIHAPUSKAN' && a.status !== 'DIMUSNAHKAN'

// Sinkronkan agregat master SKPD
const skpdById = new Map(skpdList.map((s) => [s.id, s]))
for (const aset of assets) {
  const skpd = skpdById.get(aset.skpdId)!
  skpd.jumlahAset += 1
  skpd.nilaiAset += aset.nilaiPerolehan
}

/** Nilai perolehan per "nama sumber dana|tahun". Biaya pemeliharaan bukan realisasi perolehan. */
export function realisasiSumberDana(): Map<string, number> {
  const total = new Map<string, number>()
  for (const a of assets) {
    const kunci = `${a.sumberDana}|${a.tanggalPerolehan.slice(0, 4)}`
    total.set(kunci, (total.get(kunci) ?? 0) + a.nilaiPerolehan - (a.nilaiPemeliharaan ?? 0))
  }
  return total
}

export const fundingSources: FundingSource[] = []

// Pagu contoh dibuat di atas realisasi agar serapan terlihat wajar pada data sedikit maupun masif.
const realisasiAwal = realisasiSumberDana()
const tahunIni = new Date().getFullYear()
const SUMBER_CONTOH: [CaraPerolehan, string, number][] = [
  ['APBD', 'APBD Kabupaten Sejahtera', 0.82],
  ['APBD_PROVINSI', 'APBD Provinsi', 0.74],
  ['APBN', 'APBN / DAK Fisik', 0.77],
  ['HIBAH', 'Hibah Pemerintah Pusat', 0],
  ['KERJA_SAMA', 'Kerja Sama Pihak Ketiga', 0],
  ['PENGADAAN_MANDIRI', 'Pengadaan Mandiri BLUD', 0.63],
  ['LAINNYA', 'Lainnya', 0],
]
for (const tahun of [tahunIni, tahunIni - 1]) {
  SUMBER_CONTOH.forEach(([jenis, nama, serapan], i) => {
    const terpakai = realisasiAwal.get(`${nama}|${tahun}`) ?? 0
    const pagu = serapan ? Math.max(100_000_000, Math.ceil(terpakai / serapan / 100_000_000) * 100_000_000) : 0
    fundingSources.push({ id: `fd-${tahun}-${i + 1}`, kode: `1.0${i + 1}`, nama, tahun, jenis, pagu, realisasi: 0 })
  })
}

/** Komponen biaya dan berkas baru dibuat saat satu aset dibuka, agar data masif tetap ringan. */
export function lengkapiAset(aset: Asset): Asset {
  aset.komponenNilai ??= pecahKomponen(aset.nilaiPerolehan - (aset.nilaiPemeliharaan ?? 0))
  if (!aset.dokumen) {
    const nama = aset.id.slice(4)
    const berkas = (jenis: AssetDocument['jenis'], awalan: string, urut: number): AssetDocument => ({
      id: `doc-${nama}-${urut}`,
      nama: `${awalan}-${nama}.pdf`,
      jenis,
      url: '#',
      ukuran: 180_000 + urut * 240_000,
      diunggahPada: aset.tanggalDokumen ?? aset.tanggalPerolehan,
    })
    aset.dokumen = [berkas('BAST', 'BAST', 1), ...(aset.kib === 'A' || aset.kib === 'C' ? [berkas('SERTIFIKAT', 'Sertifikat', 2)] : [])]
  }
  return aset
}

/* ─────────────────────────── Mutasi aset ─────────────────────────── */

const plusHari = (tanggal: string, hari: number): string =>
  new Date(Math.min(Date.now(), new Date(tanggal).getTime() + hari * 86_400_000)).toISOString()

export const mutasiPerolehan = (asset: Asset): AssetMutation => ({
  id: `mut-${asset.id}-1`,
  assetId: asset.id,
  tanggal: asset.tanggalPerolehan,
  jenis: 'PEROLEHAN',
  keterangan: `Perolehan barang, ${asset.sumberDana}`,
  nilai: asset.nilaiPerolehan,
  oleh: asset.pengurusBarang ?? 'Pengurus Barang',
})

// Data masif hanya menyimpan riwayat sebagian aset; sisanya disusun saat dibuka.
const langkahRiwayat = masif ? 50 : 1
export const mutations: AssetMutation[] = []
for (let i = 0; i < assets.length; i += langkahRiwayat) {
  const asset = assets[i]
  const oleh = asset.pengurusBarang ?? 'Pengurus Barang'
  mutations.push(mutasiPerolehan(asset))
  if (asset.ruangan && i % 7 === 0) {
    mutations.push({
      id: `mut-${asset.id}-2`, assetId: asset.id, tanggal: plusHari(asset.tanggalPerolehan, 200),
      jenis: 'MUTASI_INTERNAL', keterangan: 'Pemindahan antar ruangan', dari: 'Gudang', ke: asset.ruangan, oleh,
    })
  }
  if (asset.status === 'DISEWA' || asset.status === 'DIPINJAMKAN') {
    mutations.push({
      id: `mut-${asset.id}-3`, assetId: asset.id, tanggal: plusHari(asset.tanggalPerolehan, 300),
      jenis: 'PEMANFAATAN', keterangan: asset.status === 'DISEWA' ? 'Disewakan kepada pihak lain' : 'Dipinjampakaikan', oleh,
    })
  }
}
for (const asset of assets) {
  if (masihAda(asset)) continue
  mutations.push({
    id: `mut-${asset.id}-9`, assetId: asset.id, tanggal: plusHari(asset.tanggalPerolehan, 900),
    jenis: 'PENGHAPUSAN',
    keterangan: asset.status === 'DIMUSNAHKAN' ? 'Barang dimusnahkan' : 'Dihapus dari daftar barang',
    nilai: asset.nilaiBuku, oleh: asset.pengurusBarang ?? 'Pengurus Barang',
  })
}

/** Contoh aset tiap SKPD untuk dokumen perencanaan dan transaksi. */
const contohPerSkpd = new Map<string, Asset[]>(skpdList.map((s) => [s.id, []]))
for (const aset of assets) {
  const daftar = contohPerSkpd.get(aset.skpdId)!
  if (daftar.length < 300) daftar.push(aset)
}
const contohAset = [...contohPerSkpd.values()].flat()
const ambilAset = (cocok: (a: Asset) => boolean, urut: number): Asset => {
  const calon = contohAset.filter(cocok)
  return calon.length ? calon[(urut * 37) % calon.length] : contohAset[urut % contohAset.length]
}

/* ─────────────────────────── Perencanaan RKBMD ─────────────────────────── */

export const rkbmds: RkbmdItem[] = Array.from({ length: 26 }, (_, i) => {
  const skpd = pick(skpdList)
  const status = pick<RkbmdItem['status']>([
    'DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'DISETUJUI', 'SELESAI', 'DITOLAK',
  ])
  const jumlah = int(1, 40)
  const diajukanPada = hoursAgo(int(24, 24 * 60))
  const catatan = status === 'DITOLAK' ? 'Belum sesuai standar kebutuhan barang.' : undefined

  const urutan = ['PENGADAAN', 'PEMELIHARAAN', 'PEMANFAATAN', 'PEMINDAHTANGANAN', 'PENGHAPUSAN'] as const
  const diminta = urutan[i % urutan.length]
  const milik = contohPerSkpd.get(skpd.id)!.filter(
    (a) => a.kib !== 'A' && a.status === 'AKTIF' && (diminta !== 'PEMELIHARAAN' || !halanganPemeliharaan(a)),
  )
  const aset = diminta === 'PENGADAAN' ? undefined : milik[i % Math.max(1, milik.length)]
  const jenis: RkbmdItem['jenis'] = aset ? diminta : 'PENGADAAN'
  const alat = kodefikasiBarang.filter((k) => k.kode.startsWith('1.3.2.'))
  const kode = alat[i % alat.length]

  const identitas = { nibar: aset?.nibar, spesifikasi: aset?.spesifikasi }
  const alasan = 'Tidak lagi digunakan untuk tugas dan fungsi SKPD.'
  const lokasi = aset?.alamat ?? aset?.lokasiNama
  const khusus: Record<RkbmdItem['jenis'], Partial<RkbmdItem>> = {
    PENGADAAN: {
      program: 'Penyediaan sarana dan prasarana kerja',
      kebutuhanMaksimum: jumlah + 5,
      jumlahOptimalisasi: 2,
      kebutuhanRiil: jumlah,
    },
    PEMELIHARAAN: {
      program: 'Pemeliharaan barang milik daerah',
      statusBarang: 'Digunakan sendiri',
      kondisi: aset?.kondisi,
      namaPemeliharaan: 'Pemeliharaan berkala',
    },
    PEMANFAATAN: { ...identitas, lokasi, peruntukan: 'Kantin pegawai', bentuk: 'Sewa', jangkaWaktu: '3 tahun' },
    PEMINDAHTANGANAN: { ...identitas, lokasi, nilaiPerolehan: aset?.nilaiPerolehan, bentuk: 'Penjualan', alasan },
    PENGHAPUSAN: { ...identitas, nilaiPerolehan: aset?.nilaiPerolehan, alasan },
  }

  return {
    id: `rkbm-${String(i + 1).padStart(3, '0')}`,
    nomor: `RKBMD/${skpd.singkatan}/${String(i + 1).padStart(3, '0')}/2026`,
    tahunAnggaran: 2026,
    skpdNama: skpd.nama,
    jenis,
    kodeBarang: aset ? (aset.kodeRekening ?? aset.golongan) : kode.kode,
    namaBarang: aset ? (aset.namaRekening ?? aset.jenis) : kode.nama,
    kib: aset?.kib ?? kibDariKode(kode.kode) ?? 'B',
    jumlah: aset ? 1 : jumlah,
    satuan: 'Unit',
    asetId: aset?.id,
    asetKodeRegister: aset?.kodeRegister,
    asetNama: aset?.nama,
    ...khusus[jenis],
    status,
    diajukanOleh: skpd.pengurusBarang,
    diajukanPada,
    catatan,
    catatanWorkflow: catatan,
    workflowHistory: seedWorkflowHistory(status, diajukanPada, skpd.pengurusBarang, catatan),
  }
})

/* Contoh tetap agar pengurus Dinas Pendidikan punya RKBMD yang bisa diteruskan menjadi pengadaan. */
{
  const skpd = skpdList[0]
  const kode = kodefikasiBarang.find((k) => k.kode === '1.3.2.02.01')!
  const diajukanPada = hoursAgo(24 * 20)
  rkbmds.push({
    id: `rkbm-${String(rkbmds.length + 1).padStart(3, '0')}`,
    nomor: `RKBMD/${skpd.singkatan}/${String(rkbmds.length + 1).padStart(3, '0')}/2026`,
    tahunAnggaran: 2026,
    skpdNama: skpd.nama,
    jenis: 'PENGADAAN',
    kodeBarang: kode.kode,
    namaBarang: kode.nama,
    kib: 'B',
    jumlah: 20,
    satuan: 'Unit',
    program: 'Penyediaan sarana dan prasarana kerja',
    kebutuhanMaksimum: 25,
    jumlahOptimalisasi: 5,
    kebutuhanRiil: 20,
    status: 'DISETUJUI',
    diajukanOleh: skpd.pengurusBarang,
    diajukanPada,
    workflowHistory: seedWorkflowHistory('DISETUJUI', diajukanPada, skpd.pengurusBarang),
  })
}

/* ─────────────────────────── Pengadaan ─────────────────────────── */

export const procurements: Procurement[] = Array.from({ length: 18 }, (_, i) => {
  const skpd = pick(skpdList)
  const mulai = new Date(yearsAgo(int(0, 1)))
  const selesai = new Date(mulai.getTime() + int(30, 180) * 24 * 3600 * 1000)
  const workflowStatus = pick<WorkflowStatus>([
    'DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DIVERIFIKASI', 'DISETUJUI', 'SELESAI', 'DITOLAK',
  ])
  const status: Procurement['status'] =
    workflowStatus === 'SELESAI'
      ? 'SELESAI'
      : workflowStatus === 'DISETUJUI'
        ? 'BERJALAN'
        : workflowStatus === 'DITOLAK'
          ? 'DIBATALKAN'
          : 'DRAFT'
  const diajukanPada = hoursAgo(int(24, 24 * 70))
  const catatan = workflowStatus === 'DITOLAK' ? 'Spesifikasi paket belum sesuai RKBMD.' : undefined
  return {
    id: `prc-${String(i + 1).padStart(3, '0')}`,
    nomor: `PENG/${String(i + 1).padStart(3, '0')}/${mulai.getFullYear()}`,
    paket: pick([
      'Pengadaan Komputer dan Perangkat Pendukung',
      'Pengadaan Kendaraan Operasional Dinas',
      'Pengadaan Furniture Ruang Pelayanan',
      'Pengadaan Alat Kesehatan Puskesmas',
      'Pengadaan Perangkat Jaringan dan Server',
      'Pengadaan Alat Peraga Pendidikan',
    ]),
    skpdNama: skpd.nama,
    metode: pick(['PENUNJUKAN_LANGSUNG', 'PENGADAAN_LANGSUNG', 'TENDER', 'E_PURCHASING', 'SWAKELOLA']),
    nilaiKontrak: money(85_000_000, 4_800_000_000),
    penyedia: pick(['PT Karya Nusantara', 'CV Mitra Teknologi', 'PT Sinar Abadi', 'CV Prima Jaya', 'PT Global Sarana']),
    mulai: mulai.toISOString(),
    selesai: selesai.toISOString(),
    progres: workflowStatus === 'SELESAI' ? 100 : workflowStatus === 'DISETUJUI' ? int(15, 92) : 0,
    status,
    workflowStatus,
    diajukanOleh: skpd.pengurusBarang,
    diajukanPada,
    catatanWorkflow: catatan,
    workflowHistory: seedWorkflowHistory(workflowStatus, diajukanPada, skpd.pengurusBarang, catatan),
  }
})

/* ─────────────────────────── Pemanfaatan ─────────────────────────── */

export const utilizations: Utilization[] = Array.from({ length: 12 }, (_, i) => {
  const objek = ambilAset((a) => (a.kib === 'C' || a.kib === 'A') && a.status === 'AKTIF', i)
  const skpd = skpdById.get(objek.skpdId)!
  const mulai = new Date(yearsAgo(int(0, 3)))
  const selesai = new Date(mulai.getTime() + int(365, 1825) * 24 * 3600 * 1000)
  const workflowStatus = pick<WorkflowStatus>([
    'DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'DISETUJUI', 'SELESAI', 'DITOLAK',
  ])
  const status: Utilization['status'] =
    workflowStatus === 'SELESAI' || selesai.getTime() < Date.now()
      ? 'BERAKHIR'
      : workflowStatus === 'DISETUJUI'
        ? 'BERJALAN'
        : workflowStatus === 'DITOLAK'
          ? 'DIBATALKAN'
          : 'DRAFT'
  const nilai = money(45_000_000, 1_800_000_000)
  const diajukanPada = hoursAgo(int(24, 24 * 120))
  const catatan = workflowStatus === 'DITOLAK' ? 'Nilai kontribusi belum sesuai kajian tim.' : undefined
  return {
    id: `utm-${String(i + 1).padStart(3, '0')}`,
    nomor: `PMP/${String(i + 1).padStart(3, '0')}/${mulai.getFullYear()}`,
    skpdNama: skpd.nama,
    bentuk: pick(['SEWA', 'PINJAM_PAKAI', 'KSP', 'BOT', 'KSPI', 'KERJA_SAMA_PEMANFAATAN']),
    objek: objek.nama,
    mitra: pick(['PT Telkom Indonesia', 'Bank Daerah', 'Koperasi Karyawan', 'PT Retail Sejahtera', 'Yayasan Pendidikan']),
    nilai,
    periodeMulai: mulai.toISOString(),
    periodeSelesai: selesai.toISOString(),
    status,
    workflowStatus,
    kontribusiTahunan: Math.round(nilai / int(2, 6)),
    diajukanOleh: skpd.pengurusBarang,
    diajukanPada,
    catatanWorkflow: catatan,
    workflowHistory: seedWorkflowHistory(workflowStatus, diajukanPada, skpd.pengurusBarang, catatan),
  }
})

/* ─────────────────────────── Pemeliharaan ─────────────────────────── */

export const maintenances: Maintenance[] = Array.from({ length: 20 }, (_, i) => {
  const asset = i < 6
    ? ambilAset((a) => a.status === 'DALAM_PEMELIHARAAN', i)
    : ambilAset((a) => (a.kib === 'B' || a.kib === 'C' || a.kib === 'D') && a.status === 'AKTIF', i)
  const mulai = new Date(Math.max(new Date(asset.tanggalPerolehan).getTime(), Date.now() - int(10, 360) * 86_400_000))
  const workflowStatus = pick<WorkflowStatus>([
    'DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'DISETUJUI', 'SELESAI', 'DITOLAK',
  ])
  const status: Maintenance['status'] =
    workflowStatus === 'SELESAI'
      ? 'SELESAI'
      : workflowStatus === 'DISETUJUI'
        ? 'BERJALAN'
        : workflowStatus === 'DITOLAK'
          ? 'GAGAL'
          : 'DIRENCANAKAN'
  const diajukanPada = hoursAgo(int(24, 24 * 90))
  const catatan = workflowStatus === 'DITOLAK' ? 'Pekerjaan belum masuk rencana pemeliharaan tahun berjalan.' : undefined
  return {
    id: `mnt-${String(i + 1).padStart(3, '0')}`,
    nomor: `PMLH/${String(i + 1).padStart(3, '0')}/2026`,
    asetId: asset.id,
    asetNama: asset.nama,
    kodeRegister: asset.kodeRegister,
    skpdNama: asset.skpdNama,
    jenis: pick(['BERKALA', 'PERBAIKAN', 'REHABILITASI']),
    pelaksana: pick(['Teknisi Internal', 'CV Servis Mandiri', 'PT Rekayasa Teknik', 'Penyedia Terkontrak']),
    biaya: money(1_500_000, 220_000_000),
    tanggalMulai: mulai.toISOString(),
    tanggalSelesai: status === 'SELESAI' ? new Date(Math.min(Date.now(), mulai.getTime() + int(3, 30) * 86_400_000)).toISOString() : undefined,
    kondisiSetelah: status === 'SELESAI' ? 'BAIK' : undefined,
    status,
    workflowStatus,
    diajukanOleh: asset.pengurusBarang ?? asset.penanggungJawab ?? 'Pengurus Barang',
    dibuatPada: diajukanPada,
    diajukanPada,
    catatanWorkflow: catatan,
    workflowHistory: seedWorkflowHistory(
      workflowStatus,
      diajukanPada,
      asset.pengurusBarang ?? asset.penanggungJawab ?? 'Pengurus Barang',
      catatan,
    ),
  }
})

for (const kerja of maintenances) {
  const aset = contohAset.find((a) => a.id === kerja.asetId)
  const tanggal = kerja.tanggalSelesai
  if (kerja.status !== 'SELESAI' || !tanggal || !aset) continue
  if (aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN' || tanggal < aset.tanggalPerolehan) continue
  const { tambahTahun } = hitungTambahanUmur(aset, kerja.biaya, komptabilitasConfig.pemeliharaanMatriks)
  aset.penyesuaian = [...(aset.penyesuaian ?? []), { tanggal, nilai: kerja.biaya, tambahTahun, keterangan: `Pemeliharaan ${kerja.nomor}` }]
  aset.nilaiPerolehan += kerja.biaya
  aset.nilaiPemeliharaan = (aset.nilaiPemeliharaan ?? 0) + kerja.biaya
  aset.masaManfaatPemeliharaan = (aset.masaManfaatPemeliharaan ?? 0) + tambahTahun
  aset.umurEkonomis += tambahTahun
  segarkanPenyusutan(aset)
  kerja.nilaiTambahan = kerja.biaya
  kerja.umurTambahan = tambahTahun
  skpdById.get(aset.skpdId)!.nilaiAset += kerja.biaya
  mutations.push({
    id: `mut-${kerja.id}`,
    assetId: aset.id,
    tanggal,
    jenis: 'PEMELIHARAAN',
    keterangan: `${kerja.nomor}: nilai bertambah sebesar biaya, masa manfaat +${tambahTahun} tahun`,
    nilai: kerja.biaya,
    oleh: aset.pengurusBarang ?? 'Pengurus Barang',
  })
}

/* ─────────────────────────── Penghapusan ─────────────────────────── */

export const disposals: Disposal[] = Array.from({ length: 15 }, (_, i) => {
  const status = (['DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'SELESAI', 'DITOLAK'] as const)[i % 7]
  const asset = status === 'SELESAI'
    ? ambilAset((a) => !masihAda(a), i)
    : ambilAset((a) => a.kib === 'B' && a.kondisi === 'RUSAK_BERAT' && masihAda(a), i)
  const cara = asset.status === 'DIMUSNAHKAN'
    ? 'PEMUSNAHAN'
    : pick<Disposal['cara']>(status === 'SELESAI' ? ['PENJUALAN', 'HIBAH', 'SEBAB_LAIN'] : ['PENJUALAN', 'TUKAR_MENUKAR', 'HIBAH', 'PEMUSNAHAN', 'SEBAB_LAIN'])
  const tanggalUsulan = hoursAgo(int(48, 24 * 200))
  const catatan = status === 'DITOLAK' ? 'Aset masih dapat dimanfaatkan oleh unit lain.' : undefined
  return {
    id: `dsp-${String(i + 1).padStart(3, '0')}`,
    nomor: `HPS/${String(i + 1).padStart(3, '0')}/2026`,
    asetId: asset.id,
    asetNama: asset.nama,
    kodeRegister: asset.kodeRegister,
    skpdNama: asset.skpdNama,
    cara,
    beritaAcara: cara === 'PEMUSNAHAN' && status === 'SELESAI'
      ? { nomor: `BA/${i + 1}/${new Date().getFullYear()}`, tanggal: tanggalUsulan.slice(0, 10), nama: 'berita-acara.pdf', url: 'data:application/pdf;base64,JVBERi0xLjQK', ukuran: 9, diunggahPada: tanggalUsulan, diunggahOleh: asset.pengurusBarang ?? 'Pengurus Barang' }
      : undefined,
    alasan: pick([
      'Rusak berat dan tidak ekonomis untuk diperbaiki',
      'Usang dan tidak sesuai kebutuhan operasional',
      'Kelebihan kapasitas setelah reorganisasi',
      'Hilang akibat bencana alam',
      'Sudah tidak layak pakai',
    ]),
    nilaiBuku: asset.nilaiBuku,
    nilaiJual: asset.nilaiBuku > 0 ? Math.round(asset.nilaiBuku * 0.35) : undefined,
    status,
    tanggalUsulan,
    nomorPersetujuan: status === 'DISETUJUI' || status === 'SELESAI' ? `SK/BPKAD/${int(100, 999)}/2026` : undefined,
    diajukanOleh: asset.pengurusBarang ?? asset.penanggungJawab ?? 'Pengurus Barang',
    diajukanPada: tanggalUsulan,
    catatanWorkflow: catatan,
    workflowHistory: seedWorkflowHistory(
      status,
      tanggalUsulan,
      asset.pengurusBarang ?? asset.penanggungJawab ?? 'Pengurus Barang',
      catatan,
    ),
  }
})

/* ─────────────────────────── Pengguna ─────────────────────────── */

export const users: AppUser[] = [
  { id: 'usr-01', nama: 'Administrator BMD', nip: '198501122010011001', username: 'admin', email: 'admin@bmd.go.id', role: 'SUPER_ADMIN', skpdNama: 'Badan Pengelolaan Keuangan dan Aset Daerah', aktif: true, terakhirMasuk: hoursAgo(1) },
  { id: 'usr-02', nama: 'Budi Santoso', nip: '198703152012031002', username: 'pengurus', email: 'budi@disdik.go.id', role: 'PENGURUS_BARANG', skpdNama: 'Dinas Pendidikan', aktif: true, terakhirMasuk: hoursAgo(5) },
  { id: 'usr-03', nama: 'Sri Wahyuni', nip: '199002202015042003', username: 'sri.wahyuni', email: 'sri@dinkes.go.id', role: 'PENGURUS_BARANG', skpdNama: 'Dinas Kesehatan', aktif: true, terakhirMasuk: hoursAgo(26) },
  { id: 'usr-04', nama: 'Hj. Nurhayati, S.E., M.Ak.', nip: '197505101999032004', username: 'admin.bmd', email: 'admin.bmd@bpkad.sejahterakab.go.id', role: 'ADMIN_BMD', skpdNama: 'Badan Pengelolaan Keuangan dan Aset Daerah', aktif: true, terakhirMasuk: hoursAgo(2) },
  { id: 'usr-05', nama: 'Dedi Kurniawan', nip: '199205182017011005', username: 'dedi.k', email: 'dedi@diskominsfo.go.id', role: 'PENYIMPAN_BARANG', skpdNama: 'Dinas Komunikasi dan Informatika', aktif: true, terakhirMasuk: hoursAgo(72) },
  { id: 'usr-06', nama: 'Ir. Bambang Sutrisno', nip: '196812121994031006', username: 'kepala.dpupr', email: 'bambang@dpupr.go.id', role: 'KEPALA_SKPD', skpdNama: 'Dinas Pekerjaan Umum dan Penataan Ruang', aktif: true, terakhirMasuk: hoursAgo(120) },
  { id: 'usr-09', nama: 'Drs. H. Ahmad Fauzi, M.Pd.', nip: '196904121995031002', username: 'kepala.disdik', email: 'kepala@disdik.go.id', role: 'KEPALA_SKPD', skpdNama: 'Dinas Pendidikan', aktif: true, terakhirMasuk: hoursAgo(30) },
  { id: 'usr-07', nama: 'Inspektorat Daerah', nip: '197001012000031007', username: 'auditor', email: 'auditor@inspektorat.go.id', role: 'AUDITOR', skpdNama: 'Inspektorat Daerah', aktif: true, terakhirMasuk: hoursAgo(240) },
  { id: 'usr-08', nama: 'Operator Arsip', nip: '199808082020121008', username: 'operator', email: 'operator@setda.go.id', role: 'VIEWER', skpdNama: 'Sekretariat Daerah', aktif: false },
]

/** Password demo (semua akun memakai pola yang sama). */
export const userPasswords: Record<string, string> = {
  admin: 'admin123',
  'admin.bmd': 'admin123',
  pengurus: 'pengurus123',
  'sri.wahyuni': 'pengurus123',
  'kabid.aset': 'admin123',
  'dedi.k': 'pengurus123',
  'kepala.dpupr': 'kepala123',
  'kepala.disdik': 'kepala123',
  auditor: 'auditor123',
  operator: 'operator123',
}

/* ─────────────────────────── Sumber dana ─────────────────────────── */


/* ─────────────────────────── Dashboard ─────────────────────── */

laporKemajuan(1)

export function buildSummary(): DashboardSummary {
  const year = new Date().getFullYear()
  const posList: PosAset[] = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'LAIN', 'SEJARAH']
  const pos = new Map(posList.map((k) => [k, { jumlah: 0, nilai: 0 }]))
  const skpd = new Map(skpdList.map((s) => [s.id, { nama: s.singkatan, jumlah: 0, nilai: 0 }]))
  const tren = new Map(Array.from({ length: 5 }, (_, i) => [String(year - 4 + i), { jumlah: 0, nilai: 0 }]))
  const total = { jumlah: 0, nilai: 0, buku: 0, susut: 0, rusak: 0, idle: 0, baru: 0 }

  for (const a of assets) {
    // Barang yang sudah dihapus tidak lagi masuk daftar barang, sama dengan laporan.
    if (!masihAda(a)) continue
    const nilai = a.nilaiPerolehan
    total.jumlah += 1
    total.nilai += nilai
    total.buku += a.nilaiBuku
    total.susut += a.akumulasiPenyusutan
    if (a.kondisi === 'RUSAK_BERAT') total.rusak += 1
    if (a.status === 'IDLE') total.idle += 1
    const p = pos.get(posAset(a))!
    p.jumlah += 1
    p.nilai += nilai
    const s = skpd.get(a.skpdId)
    if (s) {
      s.jumlah += 1
      s.nilai += nilai
    }
    const tahun = a.tanggalPerolehan.slice(0, 4)
    if (tahun === String(year)) total.baru += 1
    const t = tren.get(tahun)
    if (t) {
      t.jumlah += 1
      t.nilai += nilai
    }
  }

  return {
    totalAset: total.jumlah,
    totalNilaiPerolehan: total.nilai,
    totalNilaiBuku: total.buku,
    totalPenyusutan: total.susut,
    totalSkpd: skpdList.length,
    asetBaruTahunIni: total.baru,
    asetRusak: total.rusak,
    asetIdle: total.idle,
    rkbmTotal: rkbmds.length,
    rkbmDisetujui: rkbmds.filter((r) => r.status === 'DISETUJUI' || r.status === 'SELESAI').length,
    // Diisi oleh handler dari sesi opname.
    opnameProgress: 0,
    perKib: posList
      .map((kib) => ({ kib, label: kib === 'LAIN' || kib === 'SEJARAH' ? POS_NON_KIB_LABEL[kib] : KIB_REF[kib].nama, ...pos.get(kib)! }))
      .filter((item) => (item.kib !== 'LAIN' && item.kib !== 'SEJARAH') || item.jumlah > 0),
    perSkpd: [...skpd.values()].sort((a, b) => b.nilai - a.nilai).slice(0, 7),
    trenPerolehan: [...tren].map(([tahun, t]) => ({ tahun: Number(tahun), ...t })),
    alerts: [],
    aktivitas: [],
  }
}

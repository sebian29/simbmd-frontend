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
  FundingSource,
  KibCode,
  KomptabilitasConfig,
  Location,
  Maintenance,
  NilaiKomponen,
  OpnameSession,
  Procurement,
  RkbmdItem,
  RoomInventory,
  Skpd,
  Utilization,
  WorkflowHistoryEntry,
  WorkflowStatus,
  KodefikasiBarang,
} from '$lib/types'
import type { PosAset } from '$lib/types'
import { POS_NON_KIB_LABEL, posAset } from '$lib/reklasifikasi'
import { KIB_REF } from '$lib/types'
import { DEFAULT_KOMPTABILITAS_CONFIG, klasifikasiKomptabilitas } from '$lib/utils/komptabilitas'

/* ------------ Dashboard ------------ */

const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5)
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const rnd = mulberry32(470_2021)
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
  ['1.01', 'Dinas Pendidikan', 'DISDIK', 'Drs. H. Ahmad Fauzi, M.Pd.'],
  ['1.02', 'Dinas Kesehatan', 'DINKES', 'dr. Hj. Siti Rahmawati, M.Kes.'],
  ['1.03', 'Dinas Pekerjaan Umum dan Penataan Ruang', 'DPUPR', 'Ir. Bambang Sutrisno, M.T.'],
  ['1.04', 'Dinas Sosial', 'DINSOS', 'Drs. Agus Salim, M.Si.'],
  ['1.05', 'Sekretariat Daerah', 'SETDA', 'Drs. H. Mulyadi, M.M.'],
  ['1.06', 'Badan Pengelolaan Keuangan dan Aset Daerah', 'BPKAD', 'Hj. Nurhayati, S.E., M.Ak.'],
  ['1.07', 'Dinas Perhubungan', 'DISHUB', 'Ir. Hendra Wijaya'],
  ['1.08', 'Dinas Lingkungan Hidup', 'DLH', 'Dewi Kartika, S.T., M.Sc.'],
  ['1.09', 'Satuan Polisi Pamong Praja', 'SATPOLPP', 'Drs. Sugiyanto, M.H.'],
  ['1.10', 'Dinas Komunikasi dan Informatika', 'DISKOMINFO', 'Rizky Pratama, S.Kom., M.T.'],
].map(([kode, nama, singkatan, kepala], i) => ({
  id: `skpd-${String(i + 1).padStart(2, '0')}`,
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
    jenis: j === 0 ? 'GEDUNG' : j === 1 ? 'RUANGAN' : 'GUDANG',
    luas: int(24, 1200),
  }))
})

/* ─────────────────────────── Template aset per KIB ─────────────────────────── */

interface Template {
  nama: string
  golongan: string
  jenis: string
  min: number
  max: number
  umur: number
  satuanLuas?: string
}


const templates: Record<KibCode, Template[]> = {
  A: [
    { nama: 'Tanah Kantor', golongan: '1.3.1.01.01', jenis: 'Tanah Bangunan Kantor Pemerintah', min: 400_000_000, max: 9_000_000_000, umur: 0, satuanLuas: 'm²' },
    { nama: 'Tanah Eks Kantor', golongan: '1.3.1.01.02', jenis: 'Tanah Bangunan Kantor', min: 250_000_000, max: 4_500_000_000, umur: 0, satuanLuas: 'm²' },
    { nama: 'Tanah Lapangan', golongan: '1.3.1.02.01', jenis: 'Tanah Lapangan Olahraga', min: 180_000_000, max: 2_200_000_000, umur: 0, satuanLuas: 'm²' },
  ],
  B: [
    { nama: 'Laptop', golongan: '1.3.2.02.01', jenis: 'Komputer Jinjing', min: 9_500_000, max: 28_000_000, umur: 5 },
    { nama: 'PC Desktop', golongan: '1.3.2.02.02', jenis: 'Komputer Desktop', min: 7_500_000, max: 18_000_000, umur: 5 },
    { nama: 'Printer Laser', golongan: '1.3.2.02.03', jenis: 'Peralatan Cetak', min: 2_800_000, max: 12_500_000, umur: 4 },
    { nama: 'AC Split', golongan: '1.3.2.03.01', jenis: 'Pendingin Ruangan', min: 4_200_000, max: 9_800_000, umur: 8 },
    { nama: 'Meja Kerja', golongan: '1.3.2.04.01', jenis: 'Furniture Kantor', min: 1_500_000, max: 6_500_000, umur: 8 },
    { nama: 'Kursi Rapat', golongan: '1.3.2.04.02', jenis: 'Furniture Kantor', min: 750_000, max: 2_800_000, umur: 6 },
    { nama: 'Proyektor', golongan: '1.3.2.05.01', jenis: 'Alat Presentasi', min: 6_500_000, max: 22_000_000, umur: 5 },
    { nama: 'Kendaraan Roda Empat', golongan: '1.3.2.06.01', jenis: 'Kendaraan Dinas', min: 185_000_000, max: 480_000_000, umur: 10 },
    { nama: 'Sepeda Motor', golongan: '1.3.2.06.02', jenis: 'Kendaraan Dinas', min: 22_000_000, max: 42_000_000, umur: 7 },
    { nama: 'Server Rack', golongan: '1.3.2.07.01', jenis: 'Peralatan Jaringan', min: 45_000_000, max: 180_000_000, umur: 6 },
    { nama: 'CCTV', golongan: '1.3.2.07.02', jenis: 'Peralatan Keamanan', min: 3_500_000, max: 14_000_000, umur: 5 },
    { nama: 'Genset', golongan: '1.3.2.08.01', jenis: 'Peralatan Listrik', min: 28_000_000, max: 120_000_000, umur: 10 },
  ],
  C: [
    { nama: 'Gedung Kantor', golongan: '1.3.3.01.01', jenis: 'Gedung Kantor Pemerintah', min: 1_200_000_000, max: 18_000_000_000, umur: 40, satuanLuas: 'm²' },
    { nama: 'Ruang Kelas', golongan: '1.3.3.02.01', jenis: 'Gedung Pendidikan', min: 380_000_000, max: 2_400_000_000, umur: 30, satuanLuas: 'm²' },
    { nama: 'Gudang Arsip', golongan: '1.3.3.03.01', jenis: 'Gedung Gudang', min: 260_000_000, max: 1_800_000_000, umur: 30, satuanLuas: 'm²' },
    { nama: 'Aula Serbaguna', golongan: '1.3.3.04.01', jenis: 'Gedung Pertemuan', min: 620_000_000, max: 4_200_000_000, umur: 30, satuanLuas: 'm²' },
  ],
  D: [
    { nama: 'Jalan Lingkungan', golongan: '1.3.4.01.01', jenis: 'Jalan Kabupaten/Kota', min: 850_000_000, max: 12_000_000_000, umur: 15 },
    { nama: 'Jembatan', golongan: '1.3.4.02.01', jenis: 'Jembatan', min: 1_400_000_000, max: 9_500_000_000, umur: 30 },
    { nama: 'Saluran Irigasi', golongan: '1.3.4.03.01', jenis: 'Jaringan Irigasi', min: 320_000_000, max: 3_800_000_000, umur: 25 },
    { nama: 'Jaringan Air Bersih', golongan: '1.3.4.04.01', jenis: 'Jaringan Air Minum', min: 540_000_000, max: 4_600_000_000, umur: 25 },
    { nama: 'Lampu Penerangan Jalan', golongan: '1.3.4.05.01', jenis: 'Instalasi Penerangan', min: 120_000_000, max: 1_100_000_000, umur: 10 },
  ],
  E: [
    { nama: 'Buku Perpustakaan', golongan: '1.3.5.01.01', jenis: 'Buku Umum', min: 45_000_000, max: 320_000_000, umur: 5 },
    { nama: 'Alat Olahraga', golongan: '1.3.5.02.01', jenis: 'Peralatan Olahraga', min: 18_000_000, max: 145_000_000, umur: 6 },
    { nama: 'Barang Kesenian', golongan: '1.3.5.03.01', jenis: 'Kesenian Daerah', min: 22_000_000, max: 180_000_000, umur: 10 },
    { nama: 'Tanaman Hias', golongan: '1.3.5.04.01', jenis: 'Tanaman', min: 8_000_000, max: 65_000_000, umur: 5 },
  ],
  F: [
    { nama: 'Pembangunan Gedung Kantor', golongan: '1.3.6.01.01', jenis: 'Konstruksi Dalam Pengerjaan', min: 2_400_000_000, max: 24_000_000_000, umur: 40 },
    { nama: 'Rehabilitasi Jalan', golongan: '1.3.6.02.01', jenis: 'Konstruksi Dalam Pengerjaan', min: 1_100_000_000, max: 8_500_000_000, umur: 15 },
  ],
  G: [
    { nama: 'Lisensi Perangkat Lunak', golongan: '1.5.3.01.01', jenis: 'Lisensi', min: 5_000_000, max: 85_000_000, umur: 5 },
    { nama: 'Aplikasi Sistem Informasi', golongan: '1.5.3.01.02', jenis: 'Perangkat Lunak', min: 40_000_000, max: 450_000_000, umur: 5 },
  ],
}

/* ─────────────────────────── Generator aset ─────────────────────────── */

const kibKeys = Object.keys(templates) as KibCode[]
const kibWeights: Record<KibCode, number> = { A: 8, B: 46, C: 14, D: 12, E: 10, F: 4, G: 3 }
const weightedKib = (): KibCode => {
  const total = Object.values(kibWeights).reduce((a, b) => a + b, 0)
  let r = rnd() * total
  for (const k of kibKeys) {
    r -= kibWeights[k]
    if (r <= 0) return k
  }
  return 'B'
}

const kondisiPool = (): Asset['kondisi'] => {
  const r = rnd()
  return r < 0.7 ? 'BAIK' : r < 0.9 ? 'RUSAK_RINGAN' : 'RUSAK_BERAT'
}

const statusPool = (): Asset['status'] => {
  const r = rnd()
  if (r < 0.78) return 'AKTIF'
  if (r < 0.85) return 'IDLE'
  if (r < 0.89) return 'DIPINJAMKAN'
  if (r < 0.93) return 'DISEWA'
  if (r < 0.97) return 'DALAM_PEMELIHARAAN'
  if (r < 0.985) return 'DIHAPUSKAN'
  return 'DIMUSNAHKAN'
}

const caraPool = (): Asset['caraPerolehan'] => {
  const r = rnd()
  if (r < 0.68) return 'APBD'
  if (r < 0.76) return 'APBN'
  if (r < 0.84) return 'HIBAH'
  if (r < 0.9) return 'APBD_PROVINSI'
  if (r < 0.95) return 'KERJA_SAMA'
  return 'PENGADAAN_MANDIRI'
}

const sumberDanaOf = (cara: Asset['caraPerolehan']): string => {
  switch (cara) {
    case 'APBD': return 'APBD Kabupaten Sejahtera'
    case 'APBD_PROVINSI': return 'APBD Provinsi'
    case 'APBN': return 'APBN / DAK Fisik'
    case 'HIBAH': return 'Hibah Pemerintah Pusat'
    case 'KERJA_SAMA': return 'Kerja Sama Pihak Ketiga'
    default: return 'Pengadaan Mandiri BLUD'
  }
}

const skpdCodeOf = (skpd: Skpd) => skpd.singkatan.slice(0, 3)

function buildAsset(index: number): Asset {
  const kib = weightedKib()
  const tpl = pick(templates[kib])
  const skpd = pick(skpdList)
  const skpdLocations = locations.filter((l) => l.skpdNama === skpd.nama)
  const loc = skpdLocations.length ? pick(skpdLocations) : locations[0]

  const ageYears = Math.min(11.5, Math.abs(rnd() - rnd()) * 12)
  const acquired = new Date(yearsAgo(ageYears))
  const nilaiPerolehan = money(tpl.min, tpl.max)
  const umur = tpl.umur
  const akumulasi = umur > 0 ? Math.round(nilaiPerolehan * Math.min(1, ageYears / umur)) : 0
  const cara = caraPool()
  const status = statusPool()
  const kondisi = status === 'DIMUSNAHKAN' || status === 'DIHAPUSKAN' ? 'RUSAK_BERAT' : kondisiPool()
  const seq = String(index + 1).padStart(4, '0')
  const komponenNilai = pecahKomponen(nilaiPerolehan)
  const tanggalDokumen = new Date(acquired.getTime() + 2 * 24 * 3600 * 1000).toISOString()

  const docs: AssetDocument[] = [
    {
      id: `doc-${seq}-1`,
      nama: `BAST-${seq}.pdf`,
      jenis: 'BAST',
      url: '#',
      ukuran: int(120_000, 2_400_000),
      diunggahPada: iso(acquired.getFullYear(), acquired.getMonth() + 1, Math.min(28, acquired.getDate() + 2)),
    },
  ]
  if (kib === 'A' || kib === 'C') {
    docs.push({
      id: `doc-${seq}-2`,
      nama: `Sertifikat-${seq}.pdf`,
      jenis: 'SERTIFIKAT',
      url: '#',
      ukuran: int(300_000, 5_200_000),
      diunggahPada: iso(acquired.getFullYear(), acquired.getMonth() + 1, Math.min(28, acquired.getDate() + 5)),
    })
  }

  return {
    id: `ast-${seq}`,
    kodeRegister: `${KIB_REF[kib].kode}.${tpl.golongan}.${skpdCodeOf(skpd)}.${seq}`,
    nibar: `NIBAR-${String(2021_0000 + index)}`,
    nama: `${tpl.nama} ${skpd.singkatan} ${seq}`,
    kib,
    golongan: tpl.golongan,
    jenis: tpl.jenis,
    skpdId: skpd.id,
    skpdNama: skpd.nama,
    unitKerja: `${skpd.singkatan}, ${pick(['Sekretariat', 'Bidang Umum', 'Bidang Keuangan', 'Sub Bagian Aset', 'UPTD'])}`,
    lokasiId: loc.id,
    lokasiNama: loc.nama,
    ruangan: pick(['Ruang 101', 'Ruang 102', 'Ruang 201', 'Ruang 202', 'Gudang', 'Lobi', 'Ruang Server']),
    alamat: loc.alamat,
    koordinat: kib === 'A' ? { lat: -6.9175 + rnd() * 0.05, lng: 107.6191 + rnd() * 0.05 } : undefined,
    tanggalPerolehan: acquired.toISOString(),
    tanggalPemakaian: acquired.toISOString(),
    nilaiPerolehan,
    akumulasiPenyusutan: akumulasi,
    nilaiBuku: nilaiPerolehan - akumulasi,
    umurEkonomis: umur,
    masaManfaatSisa: Math.max(0, Math.round((umur - ageYears) * 10) / 10),
    kondisi,
    status,
    caraPerolehan: cara,
    sumberDana: sumberDanaOf(cara),
    nomorDokumen: `SP2D/${acquired.getFullYear()}/${String(int(1, 999)).padStart(3, '0')}`,
    tanggalDokumen,
    komponenNilai,
    komptabilitas: klasifikasiKomptabilitas(kib, nilaiPerolehan, komptabilitasConfig),
    pengurusBarang: skpd.pengurusBarang,
    penanggungJawab: pick(['Kepala Dinas', 'Sekretaris', 'Kasubbag Umum', 'Kepala UPTD']),
    luas: tpl.satuanLuas ? int(60, 4800) : undefined,
    satuanLuas: tpl.satuanLuas,
    spesifikasi:
      kib === 'B'
        ? pick([
            'Intel Core i5 · RAM 16 GB · SSD 512 GB · Windows 11 Pro',
            'Kapasitas 1.5 PK · Daya 1.200 W · Refrigeran R32',
            'Mesin 1.500 cc · Bensin · Tahun 2022 · Warna Putih',
            'Cetak 40 ppm · Duplex · Network Ready',
          ])
        : undefined,
    dokumen: docs,
    createdAt: acquired.toISOString(),
    updatedAt: hoursAgo(int(1, 24 * 40)),
    createdBy: skpd.pengurusBarang,
  }
}

export const assets: Asset[] = Array.from({ length: 148 }, (_, i) => buildAsset(i))

// Sinkronkan agregat master SKPD
for (const skpd of skpdList) {
  const owned = assets.filter((a) => a.skpdId === skpd.id)
  skpd.jumlahAset = owned.length
  skpd.nilaiAset = owned.reduce((sum, a) => sum + a.nilaiPerolehan, 0)
}

/* ─────────────────────────── Mutasi aset ─────────────────────────── */

const mutationLabels: Record<AssetMutation['jenis'], string> = {
  PEROLEHAN: 'Perolehan aset dari pengadaan',
  MUTASI_INTERNAL: 'Mutasi antar ruangan',
  PINDAH_SKPD: 'Pemindahtanganan antar SKPD',
  REVALUASI: 'Revaluasi nilai aset',
  REKLASIFIKASI: 'Reklasifikasi barang',
  PENYUSUTAN: 'Penyusutan periode berjalan',
  PEMELIHARAAN: 'Pemeliharaan dan perbaikan',
  PEMANFAATAN: 'Pemanfaatan oleh pihak ketiga',
  PENGHAPUSAN: 'Penghapusan aset dari daftar BMD',
}

export const mutations: AssetMutation[] = assets.flatMap((asset) => {
  const count = int(2, 4)
  return Array.from({ length: count }, (_, j) => {
    const jenis = pick((Object.keys(mutationLabels) as AssetMutation['jenis'][]).filter((k) => k !== 'REKLASIFIKASI'))
    const date = new Date(new Date(asset.tanggalPerolehan).getTime() + j * int(60, 400) * 24 * 3600 * 1000)
    return {
      id: `mut-${asset.id}-${j + 1}`,
      assetId: asset.id,
      tanggal: date.toISOString(),
      jenis,
      keterangan: mutationLabels[jenis],
      nilai: jenis === 'REVALUASI' ? Math.round(asset.nilaiPerolehan * 1.1) : undefined,
      dari: jenis === 'MUTASI_INTERNAL' ? 'Ruang 101' : undefined,
      ke: jenis === 'MUTASI_INTERNAL' ? 'Ruang 202' : undefined,
      oleh: asset.pengurusBarang ?? 'Pengurus Barang',
    }
  })
})

/* ─────────────────────────── Perencanaan RKBMD ─────────────────────────── */

export const rkbmds: RkbmdItem[] = Array.from({ length: 26 }, (_, i) => {
  const tpl = pick(templates[pick(kibKeys)])
  const skpd = pick(skpdList)
  const status = pick<RkbmdItem['status']>([
    'DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'DISETUJUI', 'SELESAI', 'DITOLAK',
  ])
  const jumlah = int(1, 40)
  const diajukanPada = hoursAgo(int(24, 24 * 60))
  const catatan = status === 'DITOLAK' ? 'Anggaran tidak tersedia pada pagu indikatif.' : undefined
  return {
    id: `rkbm-${String(i + 1).padStart(3, '0')}`,
    nomor: `RKBMD/${skpd.singkatan}/${String(i + 1).padStart(3, '0')}/2026`,
    tahunAnggaran: 2026,
    skpdNama: skpd.nama,
    namaBarang: tpl.nama,
    kib: pick(kibKeys),
    jenis: pick(['BARU', 'PENGGANTIAN', 'PEMELIHARAAN', 'PEMANFAATAN']),
    jumlah,
    satuan: pick(['Unit', 'Buah', 'Set', 'Paket', 'm²']),
    estimasiBiaya: tpl.min * jumlah,
    sumberDana: pick(['APBD', 'DAK Fisik', 'APBN', 'BLUD']),
    prioritas: pick(['TINGGI', 'SEDANG', 'RENDAH']),
    status,
    diajukanOleh: skpd.pengurusBarang,
    diajukanPada,
    catatan,
    catatanWorkflow: catatan,
    workflowHistory: seedWorkflowHistory(status, diajukanPada, skpd.pengurusBarang, catatan),
  }
})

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
  const skpd = pick(skpdList)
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
    objek: pick([
      'Gedung Serbaguna', 'Lahan Parkir Kantor', 'Aula Pertemuan', 'Kantin Kantor',
      'Menara Telekomunikasi', 'Gudang Logistik', 'Ruang Usaha Lobi',
    ]),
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
  const asset = pick(assets)
  const mulai = new Date(yearsAgo(int(0, 1)))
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
    asetNama: asset.nama,
    kodeRegister: asset.kodeRegister,
    skpdNama: asset.skpdNama,
    jenis: pick(['BERKALA', 'PERBAIKAN', 'REHABILITASI']),
    pelaksana: pick(['Teknisi Internal', 'CV Servis Mandiri', 'PT Rekayasa Teknik', 'Penyedia Terkontrak']),
    biaya: money(1_500_000, 220_000_000),
    tanggalMulai: mulai.toISOString(),
    tanggalSelesai: status === 'SELESAI' ? new Date(mulai.getTime() + int(3, 30) * 86_400_000).toISOString() : undefined,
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

/* ─────────────────────────── Penghapusan ─────────────────────────── */

export const disposals: Disposal[] = Array.from({ length: 15 }, (_, i) => {
  const asset = pick(assets.filter((a) => a.kib !== 'A'))
  const status = pick<WorkflowStatus>(['DRAFT', 'DIAJUKAN', 'DIAJUKAN', 'DIVERIFIKASI', 'DISETUJUI', 'SELESAI', 'DITOLAK'])
  const tanggalUsulan = hoursAgo(int(48, 24 * 200))
  const catatan = status === 'DITOLAK' ? 'Aset masih dapat dimanfaatkan oleh unit lain.' : undefined
  return {
    id: `dsp-${String(i + 1).padStart(3, '0')}`,
    nomor: `HPS/${String(i + 1).padStart(3, '0')}/2026`,
    asetNama: asset.nama,
    kodeRegister: asset.kodeRegister,
    skpdNama: asset.skpdNama,
    cara: pick(['PENJUALAN', 'TUKAR_MENUKAR', 'HIBAH', 'PEMUSNAHAN', 'SEBAB_LAIN']),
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

/* ─────────────────────────── Penatausahaan ─────────────────────────── */

export const roomInventories: RoomInventory[] = Array.from({ length: 14 }, (_, i) => {
  const skpd = pick(skpdList)
  return {
    id: `kir-${String(i + 1).padStart(3, '0')}`,
    skpdNama: skpd.nama,
    ruangan: `${pick(['Ruang Rapat', 'Ruang Kerja', 'Ruang Pelayanan', 'Gudang'])} ${int(101, 305)}`,
    penanggungJawab: skpd.pengurusBarang,
    jumlahItem: int(8, 85),
    nilai: money(25_000_000, 1_600_000_000),
    terakhirOpname: hoursAgo(int(24 * 5, 24 * 300)),
    status: pick(['LENGKAP', 'LENGKAP', 'BELUM_LENGKAP', 'SELISIH']),
  }
})

export const opnameSessions: OpnameSession[] = Array.from({ length: 6 }, (_, i) => {
  const skpd = skpdList[i]
  const total = int(40, 120)
  const sudah = int(20, total)
  return {
    id: `opn-${String(i + 1).padStart(3, '0')}`,
    periode: 'Semester II 2026',
    skpdNama: skpd.nama,
    totalAset: total,
    sudahDicek: sudah,
    ditemukan: Math.max(0, sudah - int(0, 4)),
    tidakDitemukan: int(0, 4),
    selisihNilai: money(-25_000_000, 18_000_000),
    status: sudah === total ? 'SELESAI' : 'BERJALAN',
    deadline: new Date(Date.now() + int(3, 40) * 86_400_000).toISOString(),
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

export const fundingSources: FundingSource[] = [
  { id: 'fd-01', kode: '1.01', nama: 'APBD Kabupaten Sejahtera', tahun: 2026, pagu: 48_500_000_000, realisasi: 31_200_000_000 },
  { id: 'fd-02', kode: '1.02', nama: 'DAK Fisik', tahun: 2026, pagu: 22_800_000_000, realisasi: 17_450_000_000 },
  { id: 'fd-03', kode: '1.03', nama: 'APBN / Dekonsentrasi', tahun: 2026, pagu: 9_600_000_000, realisasi: 4_100_000_000 },
  { id: 'fd-04', kode: '1.04', nama: 'Hibah Pemerintah Pusat', tahun: 2026, pagu: 3_250_000_000, realisasi: 2_900_000_000 },
  { id: 'fd-05', kode: '1.05', nama: 'BLUD RSUD', tahun: 2026, pagu: 15_700_000_000, realisasi: 9_850_000_000 },
  { id: 'fd-06', kode: '1.06', nama: 'Kerja Sama Pihak Ketiga', tahun: 2026, pagu: 1_800_000_000, realisasi: 640_000_000 },
]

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

/* Kode rekening aset contoh, dipetakan dari golongan template ke master kodefikasi. */
const REKENING_PER_GOLONGAN: Record<string, string> = {
  '1.3.1.01.01': 'kfb-00010',
  '1.3.1.01.02': 'kfb-00010',
  '1.3.1.02.01': 'kfb-00010',
  '1.3.2.02.01': 'kfb-00040',
  '1.3.2.02.02': 'kfb-00041',
  '1.3.2.02.03': 'kfb-00042',
  '1.3.2.03.01': 'kfb-00020',
  '1.3.2.05.01': 'kfb-00020',
  '1.3.2.07.02': 'kfb-00020',
  '1.3.2.04.01': 'kfb-00033',
  '1.3.2.04.02': 'kfb-00033',
  '1.3.2.06.01': 'kfb-00023',
  '1.3.2.06.02': 'kfb-00023',
  '1.3.2.07.01': 'kfb-00032',
  '1.3.2.08.01': 'kfb-00022',
  '1.3.3.01.01': 'kfb-00034',
  '1.3.3.02.01': 'kfb-00012',
  '1.3.3.03.01': 'kfb-00012',
  '1.3.3.04.01': 'kfb-00012',
  '1.3.4.01.01': 'kfb-00091',
  '1.3.4.02.01': 'kfb-00091',
  '1.3.4.03.01': 'kfb-00092',
  '1.3.4.05.01': 'kfb-00093',
  '1.3.4.04.01': 'kfb-00094',
  '1.3.5.01.01': 'kfb-00071',
  '1.3.5.02.01': 'kfb-00072',
  '1.3.5.03.01': 'kfb-00072',
  '1.3.5.04.01': 'kfb-00070',
  '1.3.6.01.01': 'kfb-00095',
  '1.3.6.02.01': 'kfb-00095',
  '1.5.3.01.01': 'kfb-00082',
  '1.5.3.01.02': 'kfb-00082',
}
for (const asset of assets) {
  const rekening = kodefikasiBarang.find((k) => k.id === REKENING_PER_GOLONGAN[asset.golongan])
  if (!rekening) continue
  asset.kodefikasiId = rekening.id
  asset.kodeRekening = rekening.kode
  asset.namaRekening = rekening.nama
}

/* ─────────────────────────── Dashboard ─────────────────────── */

export function buildSummary(): DashboardSummary {
  const totalNilaiPerolehan = assets.reduce((s, a) => s + a.nilaiPerolehan, 0)
  const totalNilaiBuku = assets.reduce((s, a) => s + a.nilaiBuku, 0)
  const totalPenyusutan = assets.reduce((s, a) => s + a.akumulasiPenyusutan, 0)
  const year = new Date().getFullYear()

  const posList: PosAset[] = [...kibKeys, 'LAIN', 'SEJARAH']
  const perKib = posList.map((kib) => {
    const owned = assets.filter((a) => posAset(a) === kib)
    return {
      kib,
      label: kib === 'LAIN' || kib === 'SEJARAH' ? POS_NON_KIB_LABEL[kib] : KIB_REF[kib].nama,
      jumlah: owned.length,
      nilai: owned.reduce((s, a) => s + a.nilaiPerolehan, 0),
    }
  }).filter((item) => kibKeys.includes(item.kib as KibCode) || item.jumlah > 0)

  const perSkpd = skpdList
    .map((s) => ({ nama: s.singkatan, jumlah: s.jumlahAset, nilai: s.nilaiAset }))
    .sort((a, b) => b.nilai - a.nilai)
    .slice(0, 7)

  const rkbmDisetujui = rkbmds.filter((r) => r.status === 'DISETUJUI' || r.status === 'SELESAI').length

  const trenPerolehan: { tahun: number; jumlah: number; nilai: number }[] = []
  for (let y = year - 4; y <= year; y++) {
    const owned = assets.filter((a) => new Date(a.tanggalPerolehan).getFullYear() === y)
    trenPerolehan.push({
      tahun: y,
      jumlah: owned.length,
      nilai: owned.reduce((s, a) => s + a.nilaiPerolehan, 0),
    })
  }

  return {
    totalAset: assets.length,
    totalNilaiPerolehan,
    totalNilaiBuku,
    totalPenyusutan,
    totalSkpd: skpdList.length,
    asetBaruTahunIni: assets.filter((a) => new Date(a.tanggalPerolehan).getFullYear() === year).length,
    asetRusak: assets.filter((a) => a.kondisi === 'RUSAK_BERAT').length,
    asetIdle: assets.filter((a) => a.status === 'IDLE').length,
    rkbmTotal: rkbmds.length,
    rkbmDisetujui,
    opnameProgress: 0,
    perKib,
    perSkpd,
    trenPerolehan,
    alerts: [
      {
        id: 'alert-1',
        judul: 'Opname fisik belum selesai',
        pesan: '3 SKPD melewati tenggat',
        modul: 'Opname',
        tanggal: new Date().toISOString(),
        level: 'DANGER' as const,
      },
    ],
    aktivitas: [],
  }
}


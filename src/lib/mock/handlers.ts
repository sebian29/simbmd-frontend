/**
 * Mock API: mensimulasikan kontrak REST backend Spring Boot.
 * Aktif hanya ketika VITE_USE_MOCK=true.
 */
import { galatPemanfaatan, galatPengadaan, halanganPemanfaatan, rkbmdTersedia } from '$lib/pengajuan'
import { bulatSen } from '$lib/utils/format'
import { config } from '$lib/config'
import type {
  Asset,
  AssetDocument,
  AssetMutation,
  AuthUser,
  DashboardAlert,
  DashboardSummary,
  UserCreate,
  UserMutation,
  UserRole,
  UserUpdate,
  Disposal,
  FundingSource,
  FundingSourceCreate,
  KibCode,
  MatriksPemeliharaanPerKib,
  KomptabilitasConfig,
  Location,
  LocationCreate,
  Maintenance,
  NilaiKomponen,
  Page,
  Procurement,
  RingkasanModul,
  ProcurementCreate,
  UtilizationCreate,
  RkbmdItem,
  Utilization,
  WorkflowAction,
  WorkflowHistoryEntry,
  WorkflowItem,
  WorkflowModule,
  WorkflowStatus,
  WorkflowSummary,
  OpnameSession,
  PersetujuanAksi,
  Reklasifikasi,
  ReklasifikasiCreate,
  ReklasifikasiPosisi,
} from '$lib/types'
import { PREFIX_ASET_LAIN, SEBAB_REKLASIFIKASI, kibDariKode, kunciPosisi, umurSetelahPindahKode, posAset, tujuanSah } from '$lib/reklasifikasi'
import { JENIS_DOKUMEN_LABEL, CARA_PEROLEHAN_LABEL, KIB_MASSAL, KIB_REF, MAKS_JUMLAH_ASET, NILAI_KOMPONEN_KEYS } from '$lib/types'
import {
  WORKFLOW_ACTIONS,
  WORKFLOW_MODULES,
  WORKFLOW_STATUS_ORDER,
  allowedActions,
  assignWorkflowStatus,
  canTransition,
  createHistoryEntry,
  normalizeWorkflowItem,
  transitionNoteRequired,
  transitionTarget,
  workflowStatusOf,
  workspaceScopeMatches,
  type WorkflowSource,
} from '$lib/workflow'
import { aksiPersetujuan, pengajuanBerjalan } from '$lib/persetujuan'
import { ApiError } from '$lib/api/errors'
import { KIB_PEMELIHARAAN, galatMatriks, hitungTambahanUmur } from '$lib/pemeliharaan'
import { parseLocationCoordinates } from '$lib/location-coordinates'
import type { QueryParams } from '$lib/api/http'
import {
  assets,
  buildSummary,
  disposals,
  fundingSources,
  realisasiSumberDana,
  komptabilitasConfig,
  kodefikasiBarang,
  lengkapiAset,
  mutasiPerolehan,
  locations,
  maintenances,
  mutations,
  procurements,
  rkbmds,
  skpdList,
  unitOrganisasi,
  userPasswords,
  users,
  utilizations,
} from './db'
import { registerBaru, registerDiperbarui, labelBaru } from './register'
import { berpagu } from '$lib/sumber-dana'
import { bandingTeks, halamanTerurut } from '$lib/pilih'
import { buildLaporan, type LaporanFilter, type LaporanJenis } from '$lib/utils/laporan'
import type { PejabatDaerah, PengaturanInstansi } from '$lib/setup'
import { posisiPenyusutan, segarkanPenyusutan, teksMasa } from '$lib/penyusutan'
import { formatNumber, formatRupiah } from '$lib/utils/format'
import { mockSetupRequest } from './setup'
import { VERSI } from '$lib/bantuan'
import { mockUmurEkonomis, umurAturan } from './umur-ekonomis'
import { mockOpname, sesiOpname } from './opname'
import { galatRkbmd, halanganPemeliharaan, RKBMD_JENIS } from '$lib/rkbmd'
import { mockMutasi, mutasiBerjalan, penghapusanBerjalan } from './mutasi'
import { mockKodefikasi } from './kodefikasi'
import { harusGanti, mockGantiPassword, mockResetPassword } from './setup'
import { alasanTolakHapus, alasanTolakKelola, alasanTolakNonaktif, alasanTolakSentuh } from '$lib/user-management-permissions'
import { mockImpor } from './impor'
import { mockImporAset } from './impor-aset'
import { isiUnitLokasi, mockOrganisasi, semuaUnit, skpdDariUnit } from './organisasi'
import { alasanSesiDitolak, buatToken, cabutSesi, endpointPublik, pemilikSesi } from './sesi'
import { pesanSesi, type AlasanSesi } from '$lib/sesi'
import {
  KOMPONEN_NOL,
  hitungNilaiPerolehan,
  klasifikasiKomptabilitas,
} from '$lib/utils/komptabilitas'

interface MockRequestInit {
  method: string
  path: string
  query?: QueryParams
  body?: unknown
  auth?: boolean
  token?: string | null
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const num = (value: unknown, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

interface AturanModul<T> {
  jenis: (item: T) => string
  perhatian: (item: T) => boolean
  nilai: (items: T[]) => number
  tambahan: (items: T[]) => number
}

function paginate<T>(items: T[], query: QueryParams = {}): Page<T> {
  const page = Math.max(0, num(query.page, 0))
  const size = Math.max(1, num(query.size, config.defaultPageSize))
  const start = page * size
  return {
    content: items.slice(start, start + size),
    page: {
      page,
      size,
      totalElements: items.length,
      totalPages: Math.ceil(items.length / size),
    },
  }
}

function sortBy<T>(items: T[], sort: unknown, fallbackKey: keyof T): T[] {
  const raw = typeof sort === 'string' ? sort : ''
  const [field, dir] = raw.split(',')
  const key = (field || fallbackKey) as keyof T
  const sign = dir === 'desc' ? -1 : 1
  return [...items].sort((a, b) => {
    const av = a[key]
    const bv = b[key]
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * sign
    return String(av ?? '').localeCompare(String(bv ?? ''), 'id') * sign
  })
}

/** Huruf kecil dari teks yang dipakai bersama banyak aset (SKPD, jenis, lokasi), dihitung sekali. */
const kecilTersimpan = new Map<string, string>()
const kecil = (teks: string): string => {
  let hasil = kecilTersimpan.get(teks)
  if (hasil === undefined) kecilTersimpan.set(teks, (hasil = teks.toLowerCase()))
  return hasil
}

function pencocokAset(query: QueryParams): (a: Asset) => boolean {
  const q = String(query.q ?? '').toLowerCase().trim()
  const kib = String(query.kib ?? '')
  const skpdId = String(query.skpdId ?? '')
  const kondisi = String(query.kondisi ?? '')
  const status = String(query.status ?? '')
  const komptabilitas = String(query.komptabilitas ?? '')
  const tahun = String(query.tahun ?? '')

  return (a) => {
    // kib: A sampai G, LAIN (Aset Lainnya), atau SEJARAH. Aset yang keluar dari pos KIB tidak ikut.
    if (kib && posAset(a) !== kib) return false
    if (skpdId && a.skpdId !== skpdId) return false
    if (kondisi && a.kondisi !== kondisi) return false
    if (status && a.status !== status) return false
    if (komptabilitas && a.komptabilitas !== komptabilitas) return false
    if (tahun && !a.tanggalPerolehan.startsWith(tahun)) return false
    if (!q) return true
    return (
      a.nama.toLowerCase().includes(q) ||
      a.kodeRegister.toLowerCase().includes(q) ||
      (a.nibar ?? '').toLowerCase().includes(q) ||
      (a.kodeLabel ?? '').toLowerCase().includes(q) ||
      kecil(a.skpdNama).includes(q) ||
      kecil(a.jenis).includes(q) ||
      kecil(a.lokasiNama).includes(q)
    )
  }
}

const filterAssets = (query: QueryParams): Asset[] => assets.filter(pencocokAset(query))

const pengurut = new Intl.Collator('id')

/** Halaman daftar aset tanpa mengurutkan seluruh isinya. */
function halamanAset(query: QueryParams): Page<Asset> {
  const [field, dir] = String(query.sort ?? 'updatedAt,desc').split(',')
  const key = (field || 'updatedAt') as keyof Asset
  const arah = dir === 'desc' ? -1 : 1
  // Tanggal ISO dan kode cukup dibandingkan biasa; hanya nama yang perlu urutan bahasa.
  const teks = key === 'nama' || key === 'skpdNama' || key === 'lokasiNama' ? pengurut.compare : bandingTeks
  const banding = (a: Asset, b: Asset): number => {
    const av = a[key]
    const bv = b[key]
    const hasil = typeof av === 'number' && typeof bv === 'number' ? av - bv : teks(String(av ?? ''), String(bv ?? ''))
    return hasil ? hasil * arah : bandingTeks(a.id, b.id)
  }
  const cocok = filterAssets(query)
  const page = Math.max(0, num(query.page, 0))
  const size = Math.max(1, num(query.size, config.defaultPageSize))
  return {
    content: halamanTerurut(cocok, banding, page * size, (page + 1) * size),
    page: { page, size, totalElements: cocok.length, totalPages: Math.ceil(cocok.length / size) },
  }
}

/** Mutasi atas aset yang lolos filter. Mutasi antar SKPD tetap tampil pada SKPD yang menyerahkan. */
function mutasiLaporan(query: QueryParams): AssetMutation[] {
  const dicari = new Set(mutations.map((m) => m.assetId))
  const cocok = pencocokAset(query)
  const ids = new Set<string>()
  for (const aset of assets) if (dicari.has(aset.id) && cocok(aset)) ids.add(aset.id)
  const dari = String(query.dari ?? '')
  const sampai = String(query.sampai ?? '')
  const skpdId = String(query.skpdId ?? '')
  return mutations
    .filter(
      (m) =>
        (ids.has(m.assetId) || Boolean(skpdId && m.skpdTerkait?.includes(skpdId))) &&
        (!dari || m.tanggal.slice(0, 10) >= dari) &&
        (!sampai || m.tanggal.slice(0, 10) <= sampai),
    )
    .sort((a, b) => bandingTeks(b.tanggal, a.tanggal))
}

/** Baris rincian per tabel pada pratinjau dan cetak; di atas ini peramban tidak sanggup menggambar. */
const BATAS_BARIS_LAPORAN = 2000

const sanitizeKomponen = (value: unknown): NilaiKomponen => {
  const raw = (value ?? {}) as Record<string, unknown>
  const hasil = { ...KOMPONEN_NOL }
  for (const key of NILAI_KOMPONEN_KEYS) {
    const n = Number(raw[key])
    hasil[key] = Number.isFinite(n) && n > 0 ? bulatSen(n) : 0
  }
  return hasil
}

const sanitizeDocuments = (value: unknown): AssetDocument[] => {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item, index) => {
      const jenis = String(item.jenis ?? 'LAINNYA')
      return {
        id: String(item.id ?? `doc-${Date.now().toString(36)}-${index}`),
        nama: String(item.nama ?? 'Dokumen'),
        jenis: (Object.hasOwn(JENIS_DOKUMEN_LABEL, jenis) ? jenis : 'LAINNYA') as AssetDocument['jenis'],
        url: String(item.url ?? ''),
        ukuran: item.ukuran !== undefined ? Number(item.ukuran) : undefined,
        diunggahPada: String(item.diunggahPada ?? nowIso()),
      }
    })
    .filter((doc) => doc.url)
}

const FIELD_TAMBAHAN = [
  'ruangan', 'kodefikasiId', 'kodeRekening', 'namaRekening',
  'merk', 'tipe', 'platNo', 'noRangka', 'noMesin', 'warnaTnkb', 'tahunPembuatan', 'cc',
  'bertingkat', 'beton', 'statusTanah', 'jumlahLantai',
  'panjangJalan', 'lebarJalan', 'jenisJalan', 'statusJalan', 'warna', 'ukuran', 'bahan',
  'nilaiKontrak', 'pelaksanaKontrak', 'lokasiProyek', 'targetSelesai', 'persentaseKemajuan',
  'noSertifikat', 'tanggalSertifikat', 'penggunaanTanah', 'nomorPabrik', 'nomorBpkb', 'konstruksi', 'judul', 'pencipta',
] as const

const reklasifikasiList: Reklasifikasi[] = []

const posisiAset = (a: Asset): ReklasifikasiPosisi => ({
  kib: a.kib,
  kodeBarang: a.kodeRekening ?? a.golongan,
  namaBarang: a.namaRekening ?? a.jenis,
  pos: a.posReklasifikasi === 'ASET_LAINNYA' ? 'Aset Lainnya'
    : a.posReklasifikasi === 'BERSEJARAH' ? 'Daftar Barang Bersejarah'
    : `KIB ${a.kib} ${KIB_REF[a.kib].nama}`,
  komptabilitas: a.komptabilitas,
  nilaiPerolehan: a.nilaiPerolehan,
  akumulasiPenyusutan: a.akumulasiPenyusutan,
  nilaiBuku: a.nilaiBuku,
})

/** Hitung keadaan aset setelah reklasifikasi tanpa mengubah aset aslinya. */
const terapkanReklasifikasi = (aset: Asset, item: Pick<Reklasifikasi, 'sebab' | 'tujuan' | 'kodefikasiId'>): Asset => {
  const hasil: Asset = { ...aset }
  const pakaiKode = (id: string | undefined) => {
    const kode = kodefikasiBarang.find((k) => k.id === id)
    if (!kode) throw new ApiError({ status: 400, title: 'Kode barang tujuan tidak ditemukan' })
    hasil.kodefikasiId = kode.id
    hasil.kodeRekening = kode.kode
    hasil.namaRekening = kode.nama
    hasil.golongan = kode.kode
    hasil.jenis = kode.nama
    return kode
  }
  if (item.tujuan === 'KODE_LAIN') {
    const kode = pakaiKode(item.kodefikasiId)
    const kib = kibDariKode(kode.kode)
    if (!kib || kode.id === aset.kodefikasiId) {
      throw new ApiError({ status: 400, title: 'Pilih kode barang aset yang berbeda dari kode sekarang' })
    }
    hasil.kib = kib
    const umur = umurSetelahPindahKode(aset, kib, umurAturan(kode.id))
    if (umur === null) {
      throw new ApiError({
        status: 400,
        title: 'Umur ekonomis kode tujuan belum diatur',
        detail: 'Isi umur ekonomis untuk kode barang itu di Master Data, lalu ajukan lagi.',
      })
    }
    if (umur === 0) {
      hasil.umurEkonomis = 0
      hasil.masaManfaatPemeliharaan = undefined
      hasil.penyesuaian = aset.penyesuaian?.map((p) => ({ ...p, tambahTahun: 0 }))
      hasil.akumulasiPenyusutan = 0
      hasil.nilaiBuku = hasil.nilaiPerolehan
      hasil.masaManfaatSisa = 0
    } else if (umur !== aset.umurEkonomis) {
      // Umur baru berlaku mulai bulan ini; penyusutan bulan yang sudah lewat tetap.
      if (aset.umurEkonomis > 0) {
        hasil.penyesuaian = [
          ...(aset.penyesuaian ?? []),
          { tanggal: nowIso(), nilai: 0, tambahTahun: umur - aset.umurEkonomis, keterangan: 'Reklasifikasi kode barang' },
        ]
      }
      hasil.umurEkonomis = umur
    }
    segarkanPenyusutan(hasil)
  } else if (item.tujuan === 'ASET_LAINNYA') {
    if (item.sebab === 'HILANG') {
      hasil.hilang = { kodefikasiId: aset.kodefikasiId, kodeRekening: aset.kodeRekening, namaRekening: aset.namaRekening, golongan: aset.golongan, jenis: aset.jenis }
    }
    pakaiKode(kodefikasiBarang.find((k) => k.kode === `${PREFIX_ASET_LAIN}.01`)?.id)
    hasil.posReklasifikasi = 'ASET_LAINNYA'
    if (item.sebab === 'RUSAK_BERAT') hasil.kondisi = 'RUSAK_BERAT'
    hasil.status = 'IDLE'
  } else if (item.tujuan === 'KEMBALI') {
    Object.assign(hasil, aset.hilang)
    hasil.jenis = aset.hilang?.jenis ?? aset.hilang?.namaRekening ?? aset.jenis
    hasil.hilang = undefined
    hasil.posReklasifikasi = undefined
    hasil.status = 'AKTIF'
  } else if (item.tujuan === 'BERSEJARAH') {
    // Pasal 24 ayat (4): dicatat dalam kuantitas tanpa nilai.
    hasil.posReklasifikasi = 'BERSEJARAH'
    hasil.nilaiPerolehan = 0
    hasil.akumulasiPenyusutan = 0
    hasil.nilaiBuku = 0
    hasil.masaManfaatSisa = 0
    hasil.komponenNilai = undefined
    hasil.nilaiPemeliharaan = undefined
    hasil.masaManfaatPemeliharaan = undefined
    hasil.penyesuaian = undefined
  } else {
    hasil.komptabilitas = aset.komptabilitas === 'EKSTRAKOMPTABEL' ? 'INTRAKOMPTABEL' : 'EKSTRAKOMPTABEL'
  }
  return hasil
}

const buatRegister = (aset: Asset, maju = true): string =>
  registerBaru(aset, skpdList.find((s) => s.id === aset.skpdId) ?? skpdList[0], locations.find((l) => l.id === aset.lokasiId), maju)

/** Register mengikuti keadaan aset sekarang; NIBAR tidak disentuh. */
const perbaruiRegister = (aset: Asset): void => {
  aset.kodeRegister = registerDiperbarui(aset, skpdList.find((s) => s.id === aset.skpdId) ?? skpdList[0], locations.find((l) => l.id === aset.lokasiId))
}

const hariIni = (): string => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

const findAsset = (id: string): Asset => {
  const asset = assets.find((a) => a.id === id)
  if (!asset) throw new ApiError({ status: 404, title: 'Aset tidak ditemukan', detail: `Aset dengan ID ${id} tidak terdaftar.` })
  return asset
}

const mockUser: AuthUser = {
  id: 'usr-01',
  nama: 'Administrator BMD',
  nip: '198501122010011001',
  username: 'admin',
  email: 'admin@bmd.go.id',
  role: 'SUPER_ADMIN',
  skpdNama: 'Badan Pengelolaan Keuangan dan Aset Daerah',
  permissions: [
    'asset:read', 'asset:write', 'asset:delete',
    'rkbm:read', 'rkbm:approve',
    'procurement:read', 'utilization:read',
    'maintenance:read', 'disposal:approve',
    'master:write', 'user:manage', 'report:export',
  ],
}

const adminBmdPermissions = [
  'asset:read', 'asset:write', 'asset:delete',
  'rkbm:read', 'rkbm:approve',
  'procurement:read', 'procurement:write',
  'utilization:read', 'utilization:write',
  'maintenance:read', 'maintenance:write',
  'disposal:read', 'disposal:approve',
  'administration:read', 'administration:write',
  'master:read', 'master:write',
  'report:export',
]

const toAuthUser = (username: string): AuthUser => {
  const user = users.find((u) => u.username === username)
  if (!user) return mockUser
  const permissions = user.role === 'SUPER_ADMIN'
    ? mockUser.permissions
    : user.role === 'ADMIN_BMD'
      ? adminBmdPermissions
      : ['asset:read', 'rkbm:read', 'procurement:read', 'report:export']
  return {
    id: user.id,
    nama: user.nama,
    nip: user.nip,
    username: user.username,
    email: user.email,
    role: user.role,
    skpdNama: user.skpdNama,
    permissions,
    wajibGantiPassword: harusGanti.has(user.username),
  }
}

const usernameFromToken = (token?: string | null): string => {
  if (!token) return 'admin'
  try {
    const payload = JSON.parse(atob(token.split('.')[1] ?? ''))
    return payload.sub ?? 'admin'
  } catch {
    return 'admin'
  }
}

const nowIso = () => new Date().toISOString()

const AKSI_LAMPAU: Record<WorkflowHistoryEntry['aksi'], string> = {
  BUAT: 'membuat', AJUKAN: 'mengajukan', VERIFIKASI: 'memverifikasi', SETUJUI: 'menyetujui', TOLAK: 'menolak', SELESAIKAN: 'menyelesaikan',
}

/** Ringkasan aset ditambah peringatan dan aktivitas yang diturunkan dari data, bukan teks tetap. */
function ringkasanDashboard(): DashboardSummary {
  const ringkasan = buildSummary()
  const sekarang = new Date()
  const berjalan = sesiOpname.filter((s) => s.status === 'BERJALAN')
  const total = berjalan.reduce((t, s) => t + s.totalAset, 0)
  const dicek = berjalan.reduce((t, s) => t + s.sudahDicek, 0)
  ringkasan.opnameProgress = total ? Math.round((dicek / total) * 100) : 0

  const lewat = berjalan.filter((s) => new Date(s.deadline) < sekarang).length
  const segera = utilizations.filter((u) => {
    const sisa = new Date(u.periodeSelesai).getTime() - sekarang.getTime()
    return u.status === 'BERJALAN' && sisa > 0 && sisa < 90 * 86_400_000
  }).length
  const peringatan: [boolean, DashboardAlert['level'], string, string, string][] = [
    [lewat > 0, 'DANGER', 'Opname fisik melewati tenggat', `${lewat} sesi opname belum selesai`, 'Opname'],
    [berjalan.length > lewat, 'WARNING', 'Opname fisik sedang berjalan', `${formatNumber(total - dicek)} barang belum diperiksa`, 'Opname'],
    [segera > 0, 'WARNING', 'Perjanjian pemanfaatan akan berakhir', `${segera} perjanjian berakhir dalam 90 hari`, 'Pemanfaatan'],
    [ringkasan.asetRusak > 0, 'INFO', 'Barang rusak berat', `${formatNumber(ringkasan.asetRusak)} barang menunggu reklasifikasi atau penghapusan`, 'Aset'],
  ]
  ringkasan.alerts = peringatan
    .filter(([tampil]) => tampil)
    .map(([, level, judul, pesan, modul], i) => ({ id: `alert-${i + 1}`, level, judul, pesan, modul, tanggal: sekarang.toISOString() }))

  const transaksi: [string, { nomor: string; workflowHistory?: WorkflowHistoryEntry[] }[]][] = [
    ['RKBMD', rkbmds], ['Pengadaan', procurements], ['Pemanfaatan', utilizations], ['Pemeliharaan', maintenances], ['Penghapusan', disposals],
  ]
  ringkasan.aktivitas = transaksi
    .flatMap(([modul, daftar]) =>
      daftar.flatMap((dok) =>
        (dok.workflowHistory ?? []).map((h) => ({
          id: `${dok.nomor}-${h.id}`, aktor: h.oleh, aksi: AKSI_LAMPAU[h.aksi], objek: dok.nomor, waktu: h.at, modul,
        })),
      ),
    )
    .filter((a) => a.waktu <= sekarang.toISOString())
    .sort((a, b) => bandingTeks(b.waktu, a.waktu))
    .slice(0, 8)
  return ringkasan
}

export async function mockRequest<T>(req: MockRequestInit): Promise<T> {
  await sleep(config.mockDelay + Math.random() * 120)

  const { method, path, query = {}, body, token } = req
  const payload = (body ?? {}) as Record<string, unknown>

  const sesiBerakhir = (code: AlasanSesi) => new ApiError({ status: 401, title: 'Sesi berakhir', detail: pesanSesi(code), code })
  const ditolak = token && path !== '/auth/logout' ? alasanSesiDitolak(token, users) : null
  if (ditolak) throw sesiBerakhir(ditolak)
  if (!token && !endpointPublik(method, path)) throw sesiBerakhir('SESI_BERAKHIR')

  // Akun dengan password sementara hanya boleh mengurus sesinya sendiri.
  if (token && harusGanti.has(usernameFromToken(token)) && !path.startsWith('/auth/') && path !== '/setup/status') {
    throw new ApiError({ status: 403, title: 'Password harus diganti', detail: 'Ganti password sementara sebelum memakai aplikasi.' })
  }
  if (path === '/auth/ganti-password' && method === 'POST') {
    return mockGantiPassword(usernameFromToken(token), payload) as T
  }
  const imporMatch = path.match(/^\/master\/(skpd|locations|funding-sources)\/import$/)
  if (imporMatch && method === 'POST') return mockImpor(imporMatch[1], payload, toAuthUser(usernameFromToken(token)).role) as T
  const unitMatch = path.match(/^\/master\/organisasi(?:\/([^/]+))?$/)
  if (unitMatch) {
    if (method === 'GET') return semuaUnit() as T
    return mockOrganisasi(method, unitMatch[1], payload, toAuthUser(usernameFromToken(token)).role, [reklasifikasiList]) as T
  }

  /* ── Health / meta ───────────────────────────────────────── */
  if (path === '/health' || path === '/actuator/health') {
    return {
      status: 'UP',
      mode: 'mock',
      timestamp: nowIso(),
      version: `${VERSI}-demo`,
      database: 'H2 (mock)',
    } as T
  }

  if (path === '/meta') {
    return {
      appName: config.appName,
      tahunAnggaran: config.tahunAnggaran,
      kib: Object.entries(KIB_REF).map(([letter, ref]) => ({ kib: letter, ...ref })),
      serverTime: nowIso(),
    } as T
  }

  /* ── Setup awal & identitas instansi ─────────────────────── */
  if (path.startsWith('/setup') || path.startsWith('/settings/')) {
    const role = path.startsWith('/settings/') && !endpointPublik(method, path) ? toAuthUser(usernameFromToken(token)).role : null
    const hasil = mockSetupRequest(method, path, payload, role) as T
    if (path === '/settings/kosongkan-data') reklasifikasiList.splice(0)
    return hasil
  }

  /* ── Auth ────────────────────────────────────────────────── */
  if (path === '/auth/login' && method === 'POST') {
    const username = String(payload.username ?? '').trim()
    const password = String(payload.password ?? '')
    const expected = userPasswords[username]
    if (!expected || expected !== password) {
      throw new ApiError({
        status: 401,
        title: 'Autentikasi gagal',
        detail: 'Username atau password tidak sesuai.',
      })
    }
    if (users.find((u) => u.username === username)?.aktif === false) {
      throw new ApiError({
        status: 401,
        title: 'Akun nonaktif',
        detail: 'Akun ini dinonaktifkan. Hubungi administrator.',
        code: 'AKUN_NONAKTIF',
      })
    }
    const user = toAuthUser(username)
    return {
      accessToken: buatToken(user),
      refreshToken: buatToken(user),
      tokenType: 'Bearer',
      expiresIn: 3600,
      user,
    } as T
  }

  if (path === '/auth/refresh' && method === 'POST') {
    const refresh = String(payload.refreshToken ?? '')
    const pemilik = pemilikSesi(refresh, users)
    if (!pemilik) throw sesiBerakhir(alasanSesiDitolak(refresh, users) ?? 'SESI_BERAKHIR')
    return {
      accessToken: buatToken(pemilik),
      tokenType: 'Bearer',
      expiresIn: 3600,
    } as T
  }

  if (path === '/auth/logout') return undefined as T

  if (path === '/auth/me') {
    return toAuthUser(usernameFromToken(token)) as T
  }

  /* ── Dashboard ───────────────────────────────────────────── */
  if (path === '/dashboard/summary') return ringkasanDashboard() as T

  /* ── Reklasifikasi ───────────────────────────────────────── */
  /** Aset yang sedang diproses di modul lain tidak boleh direklasifikasi. */
  const pastikanTanpaProsesLain = (assetId: string): void => {
    const proses = mutasiBerjalan(assetId) ? 'mutasi' : penghapusanBerjalan(assetId) ? 'penghapusan' : ''
    if (proses) throw new ApiError({ status: 409, title: `Aset ini sedang dalam proses ${proses}`, detail: `Selesaikan atau tolak usulan ${proses}nya lebih dulu.` })
  }

  if (path === '/mutasi' || path.startsWith('/mutasi/')) {
    return mockMutasi(method, path, payload, toAuthUser(usernameFromToken(token)), (id) =>
      reklasifikasiList.some((r) => r.assetId === id && pengajuanBerjalan(r)),
    ) as T
  }

  if (path === '/reklasifikasi' || path.startsWith('/reklasifikasi/')) {
    const user = toAuthUser(usernameFromToken(token))
    const terikat = ['PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'].includes(user.role)
    const catatan = String(payload.catatan ?? '').trim()
    const tolakAkses = () =>
      new ApiError({ status: 403, title: 'Tidak berwenang', detail: 'Peran atau SKPD Anda tidak berhak melakukan tindakan ini.' })
    const catat = (item: Reklasifikasi, aksi: PersetujuanAksi) =>
      item.riwayat.push({ at: nowIso(), userId: user.id, oleh: user.nama, role: user.role, aksi, catatan: catatan || undefined })

    if (path === '/reklasifikasi' && method === 'GET') {
      return reklasifikasiList.filter((r) => !terikat || r.skpdNama === user.skpdNama) as T
    }

    if (path === '/reklasifikasi' && method === 'POST') {
      const input = payload as unknown as ReklasifikasiCreate
      const aset = findAsset(String(input.assetId ?? ''))
      if (!aksiPersetujuan(user, aset.skpdNama).includes('AJUKAN')) throw tolakAkses()
      if (!SEBAB_REKLASIFIKASI[input.sebab] || !tujuanSah(aset, input.sebab).includes(input.tujuan)) {
        throw new ApiError({ status: 400, title: 'Penyebab reklasifikasi tidak berlaku untuk aset ini' })
      }
      const dok = input.dokumen
      if (!dok?.jenis || !dok.nomor?.trim() || !dok.tanggal) {
        throw new ApiError({ status: 400, title: 'Dokumen sumber wajib lengkap' })
      }
      if (dok.tanggal > hariIni()) {
        throw new ApiError({ status: 400, title: 'Tanggal dokumen tidak boleh di masa depan' })
      }
      if (reklasifikasiList.some((r) => r.assetId === aset.id && pengajuanBerjalan(r))) {
        throw new ApiError({ status: 409, title: 'Aset ini masih punya pengajuan berjalan' })
      }
      pastikanTanpaProsesLain(aset.id)
      segarkanPenyusutan(aset)
      const sesudah = posisiAset(terapkanReklasifikasi(aset, input))
      const urut = reklasifikasiList.length + 1
      const item: Reklasifikasi = {
        id: `rk-${urut}`,
        nomor: `RKL/${new Date().getFullYear()}/${String(urut).padStart(4, '0')}`,
        assetId: aset.id,
        assetNama: aset.nama,
        nibar: aset.nibar,
        kodeRegister: aset.kodeRegister,
        skpdId: aset.skpdId,
        skpdNama: aset.skpdNama,
        sebab: input.sebab,
        tujuan: input.tujuan,
        kodefikasiId: input.tujuan === 'KODE_LAIN' ? input.kodefikasiId : undefined,
        dokumen: { jenis: dok.jenis, nomor: dok.nomor.trim(), tanggal: dok.tanggal },
        dokumenPendukung: input.dokumenPendukung?.trim() || undefined,
        keterangan: input.keterangan?.trim() || undefined,
        sebelum: posisiAset(aset),
        sesudah,
        status: 'DIAJUKAN',
        riwayat: [],
      }
      catat(item, 'AJUKAN')
      reklasifikasiList.unshift(item)
      return item as T
    }

    const itemMatch = path.match(/^\/reklasifikasi\/([^/]+)$/)
    if (itemMatch && method === 'PATCH') {
      const item = reklasifikasiList.find((r) => r.id === itemMatch[1])
      if (!item) throw new ApiError({ status: 404, title: 'Pengajuan tidak ditemukan' })
      const aksi = payload.aksi as PersetujuanAksi
      if (!pengajuanBerjalan(item) || aksi === 'AJUKAN' || !aksiPersetujuan(user, item.skpdNama, item).includes(aksi)) {
        throw tolakAkses()
      }
      if (aksi === 'TOLAK') {
        if (!catatan) throw new ApiError({ status: 400, title: 'Alasan penolakan wajib diisi' })
        item.status = 'DITOLAK'
      } else {
        const aset = findAsset(item.assetId)
        segarkanPenyusutan(aset)
        // Aset bisa sudah dihapus, dimutasi, atau berubah nilainya sejak diajukan.
        if (kunciPosisi(posisiAset(aset)) !== kunciPosisi(item.sebelum) || aset.skpdId !== item.skpdId || !tujuanSah(aset, item.sebab).includes(item.tujuan)) {
          throw new ApiError({ status: 409, title: 'Data aset berubah sejak diajukan', detail: 'Tolak pengajuan ini, lalu ajukan ulang.' })
        }
        pastikanTanpaProsesLain(aset.id)
        // Angka penyusutan dicatat pada saat tindakan, bukan saat diajukan.
        item.sebelum = posisiAset(aset)
        item.sesudah = posisiAset(terapkanReklasifikasi(aset, item))
        if (aksi === 'VERIFIKASI') item.status = 'DIVERIFIKASI'
        else {
          Object.assign(aset, terapkanReklasifikasi(aset, item), { updatedAt: nowIso() })
          perbaruiRegister(aset)
          item.status = 'SELESAI'
          mutations.unshift({
            id: `mut-${item.id}`,
            assetId: aset.id,
            tanggal: nowIso(),
            jenis: 'REKLASIFIKASI',
            keterangan: `${item.nomor}, ${SEBAB_REKLASIFIKASI[item.sebab].label}: ${item.sebelum.pos} (${item.sebelum.kodeBarang}) ke ${item.sesudah.pos} (${item.sesudah.kodeBarang})`,
            dari: item.sebelum.pos,
            ke: item.sesudah.pos,
            nilai: item.sebelum.nilaiPerolehan,
            oleh: user.nama,
          })
        }
      }
      catat(item, aksi)
      return item as T
    }
    throw new ApiError({ status: 404, title: 'Endpoint tidak ditemukan' })
  }

  /* ── Aset ────────────────────────────────────────────────── */
  if (path === '/assets' && method === 'GET') return halamanAset(query) as T

  if (path === '/assets/next-register' && method === 'GET') {
    const skpd = skpdList.find((s) => s.id === query.skpdId)
    const kode = kodefikasiBarang.find((k) => k.id === query.kodefikasiId)
    const tanggalPerolehan = String(query.tanggalPerolehan ?? '')
    if (!skpd || !kode || !/^\d{4}/.test(tanggalPerolehan)) return { kodeRegister: '' } as T
    const data = {
      kodeRekening: kode.kode,
      golongan: kode.kode,
      tanggalPerolehan,
      komptabilitas: query.komptabilitas as Asset['komptabilitas'],
    }
    return { kodeRegister: registerBaru(data, skpd, locations.find((l) => l.id === query.lokasiId), false) } as T
  }

  const buatAset = (payload: Record<string, unknown>): Asset => {
    const kib = (payload.kib as Asset['kib']) ?? 'B'
    const komponen = sanitizeKomponen(payload.komponenNilai)
    const nilai = hitungNilaiPerolehan(komponen)
    if (nilai <= 0) {
      throw new ApiError({
        status: 400,
        title: 'Nilai perolehan belum valid',
        detail: 'Isi minimal satu komponen biaya dengan nilai lebih dari nol.',
      })
    }
    const lat = payload.latitude !== undefined && payload.latitude !== '' ? Number(payload.latitude) : undefined
    const lng = payload.longitude !== undefined && payload.longitude !== '' ? Number(payload.longitude) : undefined
    const koordinat = (payload.koordinat as { lat: number; lng: number } | undefined)
      ?? (lat !== undefined && lng !== undefined && !isNaN(lat) && !isNaN(lng) ? { lat, lng } : undefined)
    const dokumen = sanitizeDocuments(payload.dokumen)
    // Umur dari aturan kodefikasi menang atas isian form; isian hanya dipakai bila kode belum punya aturan.
    const umurBaru = umurAturan(payload.kodefikasiId ? String(payload.kodefikasiId) : undefined) ?? num(payload.umurEkonomis, num(payload.umurBawaan, 5))
    const created: Asset = {
      id: `ast-${String(assets.length + 1).padStart(4, '0')}-${Date.now().toString(36)}`,
      kodeRegister: '',
      nama: String(payload.nama ?? 'Aset Baru'),
      kib,
      golongan: String(payload.golongan ?? '-'),
      jenis: String(payload.jenis ?? '-'),
      skpdId: String(payload.skpdId ?? skpdList[0].id),
      skpdNama: String(payload.skpdNama ?? skpdList[0].nama),
      unitKerja: String(payload.unitKerja ?? '-'),
      lokasiId: String(payload.lokasiId ?? locations[0].id),
      lokasiNama: String(payload.lokasiNama ?? locations[0].nama),
      alamat: String(payload.alamat ?? ''),
      koordinat,
      luas: payload.luas !== undefined && payload.luas !== null ? Number(payload.luas) : undefined,
      tanggalPerolehan: String(payload.tanggalPerolehan ?? nowIso()),
      tanggalDokumen: payload.tanggalDokumen ? String(payload.tanggalDokumen) : undefined,
      komponenNilai: komponen,
      komptabilitas: (payload.komptabilitas as Asset['komptabilitas'])
        ?? klasifikasiKomptabilitas(kib, nilai, komptabilitasConfig),
      nilaiPerolehan: nilai,
      akumulasiPenyusutan: 0,
      nilaiBuku: nilai,
      umurEkonomis: umurBaru,
      masaManfaatSisa: umurBaru,
      kondisi: (payload.kondisi as Asset['kondisi']) ?? 'BAIK',
      status: (payload.status as Asset['status']) ?? 'AKTIF',
      caraPerolehan: (payload.caraPerolehan as Asset['caraPerolehan']) ?? 'APBD',
      sumberDana: String(payload.sumberDana ?? 'APBD'),
      nomorDokumen: String(payload.nomorDokumen ?? ''),
      pengurusBarang: String(payload.pengurusBarang ?? '-'),
      penanggungJawab: String(payload.penanggungJawab ?? '-'),
      spesifikasi: payload.spesifikasi ? String(payload.spesifikasi) : undefined,
      fotoUrl: dokumen.find((doc) => doc.jenis === 'FOTO')?.url,
      dokumen,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Administrator BMD',
    }
    for (const key of FIELD_TAMBAHAN) {
      if (payload[key] !== undefined) (created as unknown as Record<string, unknown>)[key] = payload[key]
    }
    segarkanPenyusutan(created)
    return created
  }

  if (path === '/assets' && method === 'POST') {
    const created = buatAset(payload)
    created.kodeRegister = buatRegister(created)
    created.nibar = created.kodeRegister
    created.kodeLabel = labelBaru(created.kib, created.createdAt)
    assets.unshift(created)
    return created as T
  }

  if (path === '/assets/import' && method === 'POST') {
    const user = toAuthUser(usernameFromToken(token))
    let urutan = 0
    return mockImporAset(payload, user, assets, (data) => {
      const item = buatAset(data)
      item.id = `${item.id}-i${++urutan}`
      item.kodeRegister = buatRegister(item)
      item.nibar = item.kodeRegister
      item.kodeLabel = labelBaru(item.kib, item.createdAt)
      item.createdBy = user.nama
      assets.unshift(item)
      return item
    }) as T
  }

  if (path === '/assets/batch' && method === 'POST') {
    const jumlah = Number(payload.jumlah)
    const data = (payload.aset ?? {}) as Record<string, unknown>
    if (!Number.isInteger(jumlah) || jumlah < 1 || jumlah > MAKS_JUMLAH_ASET) {
      throw new ApiError({
        status: 400,
        title: 'Jumlah tidak valid',
        detail: `Jumlah harus bilangan bulat 1 sampai ${MAKS_JUMLAH_ASET}.`,
        fieldErrors: { jumlah: `Isi bilangan bulat 1 sampai ${MAKS_JUMLAH_ASET}.` },
      })
    }
    if (!KIB_MASSAL.includes(data.kib as KibCode)) {
      throw new ApiError({ status: 400, title: 'Golongan tidak mendukung input massal', detail: 'Input jumlah hanya untuk KIB B, E, dan G.' })
    }
    // Validasi seluruhnya sebelum menyimpan agar tidak ada hasil setengah jadi.
    const items = Array.from({ length: jumlah }, () => buatAset(data))
    items.forEach((item, i) => {
      item.id = `${item.id}-${i + 1}`
      item.kodeRegister = buatRegister(item)
      item.nibar = item.kodeRegister
      item.kodeLabel = labelBaru(item.kib, item.createdAt)
    })
    assets.unshift(...items)
    return { jumlah, items } as T
  }

  const assetMatch = path.match(/^\/assets\/([^/]+)(\/mutations)?$/)
  if (assetMatch) {
    const [, id, sub] = assetMatch
    const asset = findAsset(id)
    if (sub === '/mutations') {
      const list = mutations
        .filter((m) => m.assetId === id)
        .sort((a, b) => b.tanggal.localeCompare(a.tanggal))
      return (list.length ? list : [mutasiPerolehan(asset)]) as T
    }
    if (method === 'GET') return lengkapiAset(asset) as T
    if (method === 'PUT' || method === 'PATCH') {
      const terkunci = (['kib', 'golongan', 'kodefikasiId', 'kodeRekening', 'namaRekening'] as const).filter(
        (key) => (key === 'kib' || asset.kodeRekening) && payload[key] !== undefined && payload[key] !== asset[key],
      )
      if (terkunci.length) {
        throw new ApiError({
          status: 409,
          title: 'Gunakan reklasifikasi',
          detail: 'KIB dan kode rekening hanya dapat diubah lewat pengajuan reklasifikasi.',
        })
      }
      const dipindah = (['skpdId', 'lokasiId', 'ruangan'] as const).some(
        (key) => asset[key] && payload[key] !== undefined && payload[key] !== asset[key],
      )
      if (dipindah) {
        throw new ApiError({
          status: 409,
          title: 'Gunakan mutasi barang',
          detail: 'SKPD, lokasi, dan ruangan hanya dapat diubah lewat menu Mutasi Barang.',
        })
      }
      const allowed = [
        'nama', 'kib', 'golongan', 'jenis', 'skpdId', 'skpdNama', 'unitKerja', 'lokasiId', 'lokasiNama',
        'ruangan', 'alamat', 'kondisi', 'status', 'caraPerolehan', 'sumberDana', 'nomorDokumen',
        'tanggalDokumen', 'komptabilitas', 'pengurusBarang', 'penanggungJawab', 'spesifikasi',
        'umurEkonomis', 'nilaiPerolehan', 'luas', 'koordinat', 'tanggalPerolehan',
        ...FIELD_TAMBAHAN,
      ] as const
      const nilaiBaru = payload.komponenNilai !== undefined
        ? hitungNilaiPerolehan(sanitizeKomponen(payload.komponenNilai)) + (asset.nilaiPemeliharaan ?? 0)
        : Number(payload.nilaiPerolehan ?? asset.nilaiPerolehan)
      const umurIkutAturan = umurAturan(asset.kodefikasiId) !== null
      for (const key of allowed) {
        if (key === 'umurEkonomis' && umurIkutAturan) continue
        if (payload[key] !== undefined) {
          ;(asset as unknown as Record<string, unknown>)[key] = payload[key]
        }
      }
      if (payload.komponenNilai !== undefined) {
        const komponen = sanitizeKomponen(payload.komponenNilai)
        const total = hitungNilaiPerolehan(komponen)
        if (total <= 0) {
          throw new ApiError({
            status: 400,
            title: 'Nilai perolehan belum valid',
            detail: 'Isi minimal satu komponen biaya dengan nilai lebih dari nol.',
          })
        }
        asset.komponenNilai = komponen
        // Nilai pemeliharaan yang sudah dikapitalisasi tetap melekat pada nilai perolehan.
        asset.nilaiPerolehan = total + (asset.nilaiPemeliharaan ?? 0)
      }
      if (payload.dokumen !== undefined) {
        asset.dokumen = sanitizeDocuments(payload.dokumen)
        asset.fotoUrl = asset.dokumen.find((doc) => doc.jenis === 'FOTO')?.url
      }
      if (payload.latitude !== undefined && payload.longitude !== undefined) {
        if (payload.latitude !== '' && payload.longitude !== '' && payload.latitude !== null && payload.longitude !== null) {
          asset.koordinat = { lat: Number(payload.latitude), lng: Number(payload.longitude) }
        } else {
          asset.koordinat = undefined
        }
      }
      asset.updatedAt = nowIso()
      segarkanPenyusutan(asset)
      perbaruiRegister(asset)
      return asset as T
    }
    if (method === 'DELETE') {
      const idx = assets.findIndex((a) => a.id === id)
      if (idx >= 0) assets.splice(idx, 1)
      return undefined as T
    }
  }

  /* ── Modul alur kerja ────────────────────────────────────── */
  const listModule = <T extends { status?: string; workflowStatus?: string }>(
    items: T[],
    defaultSort: string,
    byWorkflow = false,
  ): T[] => {
    const q = String(query.q ?? '').toLowerCase()
    const status = String(query.status ?? '')
    const workflowStatus = String(query.workflowStatus ?? '')
    let filtered = items
    if (q) filtered = filtered.filter((item) => JSON.stringify(item).toLowerCase().includes(q))
    if (byWorkflow) {
      if (workflowStatus) filtered = filtered.filter((item) => item.workflowStatus === workflowStatus)
      if (status) filtered = filtered.filter((item) => item.status === status)
    } else if (status) {
      filtered = filtered.filter((item) => item.status === status)
    }
    return sortBy(filtered, query.sort ?? defaultSort, 'id' as keyof T)
  }

  /** Saringan jenis dokumen dan "perlu perhatian" di atas saringan daftar biasa. */
  const daftarModul = <T extends { status?: string; workflowStatus?: string }>(
    items: T[],
    defaultSort: string,
    aturan: AturanModul<T>,
  ): T[] => {
    let hasil = items
    if (query.jenis) hasil = hasil.filter((item) => aturan.jenis(item) === query.jenis)
    if (query.perhatian === 'true') hasil = hasil.filter(aturan.perhatian)
    return listModule(hasil, defaultSort, true)
  }

  /** Dihitung dari hasil pencarian dan jenis, tanpa saringan status. */
  const ringkasanModul = <T extends { status?: string; workflowStatus?: WorkflowStatus }>(
    items: T[],
    aturan: AturanModul<T>,
  ): RingkasanModul => {
    const q = String(query.q ?? '').toLowerCase()
    const cocok = items.filter(
      (item) => (!query.jenis || aturan.jenis(item) === query.jenis) && (!q || JSON.stringify(item).toLowerCase().includes(q)),
    )
    const perStatus: RingkasanModul['perStatus'] = {}
    for (const item of cocok) if (item.workflowStatus) perStatus[item.workflowStatus] = (perStatus[item.workflowStatus] ?? 0) + 1
    return {
      jumlah: cocok.length,
      perStatus,
      nilai: aturan.nilai(cocok),
      tambahan: aturan.tambahan(cocok),
      perhatian: cocok.filter(aturan.perhatian).length,
    }
  }

  const tanggalKini = hariIni()
  const jumlahkan = <T>(items: T[], ambil: (item: T) => number) => items.reduce((total, item) => total + ambil(item), 0)

  const aturanPengadaan: AturanModul<Procurement> = {
    jenis: (p) => p.metode,
    perhatian: (p) => p.progres < 100 && p.workflowStatus !== 'DITOLAK' && p.selesai.slice(0, 10) < tanggalKini,
    nilai: (d) => jumlahkan(d, (p) => (p.workflowStatus === 'DITOLAK' ? 0 : p.nilaiKontrak)),
    tambahan: (d) => {
      const jalan = d.filter((p) => p.status === 'BERJALAN')
      return jalan.length ? Math.round(jumlahkan(jalan, (p) => p.progres) / jalan.length) : 0
    },
  }
  const batasBerakhir = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10)
  const aturanPemanfaatan: AturanModul<Utilization> = {
    jenis: (u) => u.bentuk,
    perhatian: (u) => u.status === 'BERJALAN' && u.periodeSelesai.slice(0, 10) >= tanggalKini && u.periodeSelesai.slice(0, 10) <= batasBerakhir,
    nilai: (d) => jumlahkan(d, (u) => (u.status === 'BERJALAN' ? u.nilai : 0)),
    tambahan: (d) => jumlahkan(d, (u) => (u.status === 'BERJALAN' ? (u.kontribusiTahunan ?? 0) : 0)),
  }
  const aturanPemeliharaan: AturanModul<Maintenance> = {
    jenis: (m) => m.jenis,
    perhatian: (m) =>
      !!m.tanggalSelesai && m.tanggalSelesai.slice(0, 10) < tanggalKini && m.workflowStatus !== 'SELESAI' && m.workflowStatus !== 'DITOLAK',
    nilai: (d) => jumlahkan(d, (m) => (m.workflowStatus === 'DITOLAK' ? 0 : m.biaya)),
    tambahan: (d) => jumlahkan(d, (m) => (m.workflowStatus === 'SELESAI' ? m.biaya : 0)),
  }

  const workflowCollections: Record<WorkflowModule, WorkflowSource[]> = {
    RKBMD: rkbmds,
    PENGADAAN: procurements,
    PEMANFAATAN: utilizations,
    PEMELIHARAAN: maintenances,
    PENGHAPUSAN: disposals,
  }

  /** Biaya dikapitalisasi ke nilai aset; masa manfaat bertambah sesuai matriks golongannya. */
  const selesaikanPemeliharaan = (id: string, oleh: string): void => {
    const kerja = maintenances.find((m) => m.id === id)
    const aset = kerja && assets.find((a) => a.id === kerja.asetId)
    // Aset bersejarah dicatat tanpa nilai, jadi tidak ada yang dikapitalisasi.
    if (!kerja || !aset || aset.posReklasifikasi === 'BERSEJARAH' || !(kerja.biaya > 0)) return
    const tanggal = kerja.tanggalSelesai ?? kerja.tanggalMulai
    const { tambahTahun } = hitungTambahanUmur(aset, kerja.biaya, komptabilitasConfig.pemeliharaanMatriks)
    const sebelum = posisiPenyusutan(aset, tanggal)
    aset.penyesuaian = [...(aset.penyesuaian ?? []), { tanggal, nilai: kerja.biaya, tambahTahun, keterangan: `Pemeliharaan ${kerja.nomor}` }]
    aset.nilaiPerolehan += kerja.biaya
    aset.nilaiPemeliharaan = (aset.nilaiPemeliharaan ?? 0) + kerja.biaya
    aset.masaManfaatPemeliharaan = (aset.masaManfaatPemeliharaan ?? 0) + tambahTahun
    aset.umurEkonomis += tambahTahun
    const sesudah = posisiPenyusutan(aset, tanggal)
    segarkanPenyusutan(aset)
    aset.updatedAt = nowIso()
    kerja.nilaiTambahan = kerja.biaya
    kerja.umurTambahan = tambahTahun
    mutations.unshift({
      id: `mut-${kerja.id}`,
      assetId: aset.id,
      // Tanggal pekerjaan yang diinput pengguna, bukan saat tombol Selesaikan diklik.
      tanggal: kerja.tanggalSelesai ?? kerja.tanggalMulai,
      jenis: 'PEMELIHARAAN',
      keterangan:
        `${kerja.nomor}: nilai buku ${formatRupiah(sebelum.nilaiBuku)} ditambah biaya ${formatRupiah(kerja.biaya)}` +
        (sesudah.sisaBulan
          ? `, disusutkan selama ${teksMasa(sesudah.sisaBulan)} (${formatRupiah(sesudah.bebanBulanan)} per bulan)`
          : ''),
      nilai: kerja.biaya,
      oleh,
    })
  }

  const tanpaBeritaAcara = () =>
    new ApiError({ status: 400, title: 'Berita acara belum diunggah', detail: 'Unggah berita acara pemusnahan sebelum menyelesaikan usulan.' })

  /** Aset keluar dari daftar barang; penyusutan berhenti pada bulan itu. */
  const selesaikanPenghapusan = (id: string, oleh: string): void => {
    const usulan = disposals.find((d) => d.id === id)
    const aset = usulan && assets.find((a) => a.id === usulan.asetId)
    if (!usulan || !aset) throw new ApiError({ status: 409, title: 'Aset usulan ini tidak ditemukan' })
    if (aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN') {
      throw new ApiError({ status: 409, title: 'Aset sudah dihapus dari daftar barang' })
    }
    if (usulan.cara === 'PEMUSNAHAN' && !usulan.beritaAcara) throw tanpaBeritaAcara()
    segarkanPenyusutan(aset)
    aset.status = usulan.cara === 'PEMUSNAHAN' ? 'DIMUSNAHKAN' : 'DIHAPUSKAN'
    aset.updatedAt = nowIso()
    usulan.nilaiBuku = aset.nilaiBuku
    mutations.unshift({
      id: `mut-${usulan.id}`,
      assetId: aset.id,
      tanggal: nowIso(),
      jenis: 'PENGHAPUSAN',
      keterangan: `${usulan.nomor}: ${usulan.cara === 'PEMUSNAHAN' ? 'dimusnahkan' : 'dihapus dari daftar barang'}, ${usulan.alasan}`,
      nilai: aset.nilaiBuku,
      oleh,
    })
  }

  const isWorkflowModule = (value: string): value is WorkflowModule =>
    Object.prototype.hasOwnProperty.call(WORKFLOW_MODULES, value)

  const findWorkflowItem = (module: WorkflowModule, id: string): WorkflowSource => {
    const item = workflowCollections[module].find((row) => row.id === id)
    if (!item) {
      throw new ApiError({
        status: 404,
        title: 'Dokumen alur kerja tidak ditemukan',
        detail: `${WORKFLOW_MODULES[module].longLabel} dengan ID ${id} tidak terdaftar.`,
      })
    }
    return item
  }

  const canSeeWorkflowItem = (user: AuthUser, item: WorkflowSource): boolean =>
    workspaceScopeMatches(user.role, item.skpdNama, user.skpdNama)

  const isMyWorkflowTask = (user: AuthUser, module: WorkflowModule, item: WorkflowSource): boolean =>
    canSeeWorkflowItem(user, item) &&
    allowedActions(user.role, {
      module,
      status: workflowStatusOf(item),
      recordSkpd: item.skpdNama,
      userSkpd: user.skpdNama,
    }).length > 0

  const syncOperationalStatus = (
    module: WorkflowModule,
    item: WorkflowSource,
    status: WorkflowStatus,
  ): void => {
    if (module === 'PENGADAAN') {
      const procurement = item as Procurement
      if (status === 'DISETUJUI') {
        procurement.status = 'BERJALAN'
        procurement.progres = Math.max(procurement.progres, 10)
      } else if (status === 'SELESAI') {
        procurement.status = 'SELESAI'
        procurement.progres = 100
      } else if (status === 'DITOLAK') {
        procurement.status = 'DIBATALKAN'
      }
    }

    if (module === 'PEMANFAATAN') {
      const utilization = item as Utilization
      if (status === 'DISETUJUI') utilization.status = 'BERJALAN'
      else if (status === 'SELESAI') utilization.status = 'BERAKHIR'
      else if (status === 'DITOLAK') utilization.status = 'DIBATALKAN'
    }

    if (module === 'PEMELIHARAAN') {
      const maintenance = item as Maintenance
      if (status === 'DISETUJUI') maintenance.status = 'BERJALAN'
      else if (status === 'SELESAI') {
        maintenance.status = 'SELESAI'
        maintenance.tanggalSelesai = maintenance.tanggalSelesai ?? nowIso()
        maintenance.kondisiSetelah = maintenance.kondisiSetelah ?? 'BAIK'
      } else if (status === 'DITOLAK') {
        maintenance.status = 'GAGAL'
      }
    }

    if (module === 'PENGHAPUSAN' && status === 'DISETUJUI') {
      const disposal = item as Disposal
      disposal.nomorPersetujuan = disposal.nomorPersetujuan
        ?? `SK/BPKAD/${Math.floor(100 + Math.random() * 900)}/${new Date().getFullYear()}`
    }
  }

  if (path === '/rkbmds' && method === 'GET') return paginate(listModule(rkbmds, 'diajukanPada,desc'), query) as T
  if (path === '/rkbmds' && method === 'POST') {
    const user = toAuthUser(usernameFromToken(token))
    const input = payload as unknown as Partial<RkbmdItem>
    const status: WorkflowStatus = input.status === 'DIAJUKAN' ? 'DIAJUKAN' : 'DRAFT'
    const at = nowIso()
    if (!RKBMD_JENIS.some((j) => j.value === input.jenis)) throw new ApiError({ status: 400, title: 'Jenis rencana tidak valid' })
    const galat = Object.values(galatRkbmd(input))
    if (galat.length) throw new ApiError({ status: 400, title: 'Usulan belum lengkap', detail: galat[0] })
    if (input.jenis !== 'PENGADAAN') {
      const aset = findAsset(String(input.asetId))
      const halangan =
        aset.skpdNama !== input.skpdNama ? 'Barang bukan milik SKPD pengusul.'
        : aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN' ? 'Barang sudah dihapus dari daftar barang.'
        : input.jenis === 'PEMELIHARAAN' ? halanganPemeliharaan(aset)
        : null
      if (halangan) throw new ApiError({ status: 409, title: 'Barang tidak dapat diusulkan', detail: halangan })
    }
    const created: RkbmdItem = {
      ...(input as RkbmdItem),
      id: `rkbm-${Date.now()}`,
      status,
      diajukanOleh: input.diajukanOleh ?? user.nama,
      diajukanPada: input.diajukanPada ?? at,
      workflowHistory: [
        createHistoryEntry({ action: 'BUAT', from: null, to: 'DRAFT', oleh: user.nama, role: user.role, at }),
        ...(status === 'DIAJUKAN'
          ? [createHistoryEntry({ action: 'AJUKAN', from: 'DRAFT', to: 'DIAJUKAN', oleh: user.nama, role: user.role, at })]
          : []),
      ],
    }
    rkbmds.unshift(created)
    return created as T
  }
  const rkbmStatus = path.match(/^\/rkbmds\/([^/]+)\/status$/)
  if (rkbmStatus && (method === 'PATCH' || method === 'POST')) {
    const item = rkbmds.find((r) => r.id === rkbmStatus[1])
    if (!item) throw new ApiError({ status: 404, title: 'RKBMD tidak ditemukan' })
    item.status = String(payload.status ?? 'DIAJUKAN') as WorkflowStatus
    return item as T
  }
  const rkbmDetail = path.match(/^\/rkbmds\/([^/]+)$/)
  if (rkbmDetail && method === 'GET') {
    const item = rkbmds.find((r) => r.id === rkbmDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'RKBMD tidak ditemukan' })
    return item as T
  }

  /** Pembuat dokumen harus boleh mengajukannya, dan peran SKPD hanya untuk SKPD sendiri. */
  const pengusul = (module: WorkflowModule, skpdNama: string) => {
    const user = toAuthUser(usernameFromToken(token))
    if (!canTransition(user.role, { module, status: 'DRAFT', action: 'AJUKAN', recordSkpd: skpdNama, userSkpd: user.skpdNama })) {
      throw new ApiError({ status: 403, title: 'Tidak berwenang membuat dokumen untuk SKPD ini' })
    }
    return user
  }
  const tolakIsian = (galat: Record<string, string>) => {
    const pertama = Object.values(galat)[0]
    if (pertama) throw new ApiError({ status: 400, title: pertama, fieldErrors: galat })
  }
  const dokumenBaru = (user: AuthUser, awalan: string, daftar: { nomor: string }[]) => {
    const tahun = new Date().getFullYear()
    let urut = daftar.length + 1
    const nomor = () => `${awalan}/${String(urut).padStart(3, '0')}/${tahun}`
    while (daftar.some((d) => d.nomor === nomor())) urut++
    return {
      nomor: nomor(),
      workflowStatus: 'DRAFT' as const,
      status: 'DRAFT' as const,
      workflowHistory: [createHistoryEntry({ action: 'BUAT', from: null, to: 'DRAFT', oleh: user.nama, role: user.role, at: nowIso() })],
    }
  }

  if (path === '/procurements/rkbmd-tersedia') {
    const user = toAuthUser(usernameFromToken(token))
    return rkbmdTersedia(rkbmds, procurements).filter(
      (r) => canTransition(user.role, { module: 'PENGADAAN', status: 'DRAFT', action: 'AJUKAN', recordSkpd: r.skpdNama, userSkpd: user.skpdNama }),
    ) as T
  }
  if (path === '/procurements' && method === 'POST') {
    const input = payload as unknown as ProcurementCreate
    const dasar = rkbmdTersedia(rkbmds, procurements).find((r) => r.id === input.rkbmdId)
    tolakIsian(galatPengadaan(input, dasar?.sisa))
    const user = pengusul('PENGADAAN', dasar!.skpdNama)
    const paket: Procurement = {
      ...dokumenBaru(user, 'PENG', procurements),
      id: `prc-${Date.now().toString(36)}-${procurements.length + 1}`,
      rkbmdId: dasar!.id,
      rkbmdNomor: dasar!.nomor,
      namaBarang: dasar!.namaBarang,
      satuan: dasar!.satuan,
      jumlah: input.jumlah,
      paket: input.paket.trim(),
      skpdNama: dasar!.skpdNama,
      metode: input.metode,
      penyedia: input.metode === 'SWAKELOLA' && !input.penyedia?.trim() ? 'Swakelola' : input.penyedia.trim(),
      nilaiKontrak: bulatSen(input.nilaiKontrak),
      mulai: input.mulai,
      selesai: input.selesai,
      progres: 0,
    }
    procurements.unshift(paket)
    return paket as T
  }
  if (path === '/utilizations' && method === 'POST') {
    const input = payload as unknown as UtilizationCreate
    tolakIsian(galatPemanfaatan(input))
    const aset = findAsset(input.asetId)
    const user = pengusul('PEMANFAATAN', aset.skpdNama)
    const halangan = halanganPemanfaatan(aset, utilizations, hariIni())
    if (halangan) throw new ApiError({ status: 409, title: `Barang ${halangan}` })
    const perjanjian: Utilization = {
      ...dokumenBaru(user, 'PMP', utilizations),
      id: `utm-${Date.now().toString(36)}-${utilizations.length + 1}`,
      asetId: aset.id,
      asetKodeRegister: aset.kodeRegister,
      skpdNama: aset.skpdNama,
      bentuk: input.bentuk,
      objek: aset.nama,
      mitra: input.mitra.trim(),
      nilai: bulatSen(input.nilai),
      kontribusiTahunan: input.kontribusiTahunan ? bulatSen(input.kontribusiTahunan) : undefined,
      periodeMulai: input.periodeMulai,
      periodeSelesai: input.periodeSelesai,
    }
    utilizations.unshift(perjanjian)
    return perjanjian as T
  }

  if (path === '/procurements/ringkasan') return ringkasanModul(procurements, aturanPengadaan) as T
  if (path === '/procurements') return paginate(daftarModul(procurements, 'mulai,desc', aturanPengadaan), query) as T
  const procurementDetail = path.match(/^\/procurements\/([^/]+)$/)
  if (procurementDetail && method === 'GET') {
    const item = procurements.find((r) => r.id === procurementDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'Paket pengadaan tidak ditemukan' })
    return item as T
  }

  if (path === '/utilizations/ringkasan') return ringkasanModul(utilizations, aturanPemanfaatan) as T
  if (path === '/utilizations') return paginate(daftarModul(utilizations, 'periodeMulai,desc', aturanPemanfaatan), query) as T
  const utilizationDetail = path.match(/^\/utilizations\/([^/]+)$/)
  if (utilizationDetail && method === 'GET') {
    const item = utilizations.find((r) => r.id === utilizationDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'Perjanjian pemanfaatan tidak ditemukan' })
    return item as T
  }

  if (path === '/maintenances' && method === 'POST') {
    const user = toAuthUser(usernameFromToken(token))
    const input = payload as unknown as Partial<Maintenance>
    const aset = findAsset(String(input.asetId ?? ''))
    if (!(Number(input.biaya) > 0)) {
      throw new ApiError({ status: 400, title: 'Biaya pemeliharaan harus lebih dari nol' })
    }
    const created: Maintenance = {
      ...(input as Maintenance),
      id: `pml-${Date.now()}`,
      dibuatPada: nowIso(),
      asetNama: aset.nama,
      kodeRegister: aset.kodeRegister,
      skpdNama: aset.skpdNama,
      biaya: Number(input.biaya),
      status: 'DIRENCANAKAN',
      workflowStatus: 'DRAFT',
      workflowHistory: [
        createHistoryEntry({ action: 'BUAT', from: null, to: 'DRAFT', oleh: user.nama, role: user.role, at: nowIso() }),
      ],
    }
    maintenances.unshift(created)
    return created as T
  }

  if (path === '/maintenances/ringkasan') return ringkasanModul(maintenances, aturanPemeliharaan) as T
  if (path === '/maintenances') return paginate(daftarModul(maintenances, 'dibuatPada,desc', aturanPemeliharaan), query) as T
  const maintenanceDetail = path.match(/^\/maintenances\/([^/]+)$/)
  if (maintenanceDetail && method === 'GET') {
    const item = maintenances.find((r) => r.id === maintenanceDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'Pekerjaan pemeliharaan tidak ditemukan' })
    return item as T
  }

  if (path === '/disposals' && method === 'POST') {
    const user = toAuthUser(usernameFromToken(token))
    const input = payload as unknown as Partial<Disposal>
    const aset = findAsset(String(input.asetId ?? ''))
    if (['PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'].includes(user.role) && aset.skpdNama !== user.skpdNama) {
      throw new ApiError({ status: 403, title: 'Tidak berwenang', detail: 'Aset ini milik SKPD lain.' })
    }
    const alasan = String(input.alasan ?? '').trim()
    if (!input.cara || !alasan) throw new ApiError({ status: 400, title: 'Cara dan alasan penghapusan wajib diisi' })
    if (aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN') {
      throw new ApiError({ status: 409, title: 'Aset sudah dihapus dari daftar barang' })
    }
    if (disposals.some((d) => d.asetId === aset.id && d.status !== 'DITOLAK' && d.status !== 'SELESAI')) {
      throw new ApiError({ status: 409, title: 'Aset ini masih punya usulan penghapusan berjalan' })
    }
    const status: WorkflowStatus = input.status === 'DIAJUKAN' ? 'DIAJUKAN' : 'DRAFT'
    const at = nowIso()
    const urut = disposals.length + 1
    const created: Disposal = {
      id: `dsp-${Date.now()}`,
      nomor: `HPS/${String(urut).padStart(3, '0')}/${new Date().getFullYear()}`,
      asetId: aset.id,
      asetNama: aset.nama,
      kodeRegister: aset.kodeRegister,
      skpdNama: aset.skpdNama,
      cara: input.cara,
      alasan,
      nilaiBuku: aset.nilaiBuku,
      nilaiJual: input.nilaiJual,
      status,
      tanggalUsulan: String(input.tanggalUsulan ?? at),
      diajukanOleh: user.nama,
      diajukanPada: at,
      workflowHistory: [
        createHistoryEntry({ action: 'BUAT', from: null, to: 'DRAFT', oleh: user.nama, role: user.role, at }),
        ...(status === 'DIAJUKAN'
          ? [createHistoryEntry({ action: 'AJUKAN', from: 'DRAFT', to: 'DIAJUKAN', oleh: user.nama, role: user.role, at })]
          : []),
      ],
    }
    disposals.unshift(created)
    return created as T
  }

  if (path === '/disposals') return paginate(listModule(disposals, 'tanggalUsulan,desc'), query) as T

  const disposalStatus = path.match(/^\/disposals\/([^/]+)\/status$/)
  if (disposalStatus && (method === 'PATCH' || method === 'POST')) {
    const item = disposals.find((d) => d.id === disposalStatus[1])
    if (!item) throw new ApiError({ status: 404, title: 'Usulan penghapusan tidak ditemukan' })
    const tujuan = String(payload.status ?? 'DIAJUKAN') as WorkflowStatus
    if (tujuan === 'SELESAI' && item.cara === 'PEMUSNAHAN' && !item.beritaAcara) throw tanpaBeritaAcara()
    item.status = tujuan
    return item as T
  }
  const disposalBerita = path.match(/^\/disposals\/([^/]+)\/berita-acara$/)
  if (disposalBerita && method === 'PUT') {
    const user = toAuthUser(usernameFromToken(token))
    const item = disposals.find((d) => d.id === disposalBerita[1])
    if (!item) throw new ApiError({ status: 404, title: 'Usulan penghapusan tidak ditemukan' })
    if (item.cara !== 'PEMUSNAHAN') throw new ApiError({ status: 400, title: 'Berita acara hanya untuk pemusnahan' })
    if (item.status !== 'DISETUJUI') {
      throw new ApiError({ status: 409, title: 'Berita acara diunggah setelah usulan disetujui' })
    }
    const scope = { module: 'PENGHAPUSAN' as const, status: item.status, recordSkpd: item.skpdNama, userSkpd: user.skpdNama }
    if (!allowedActions(user.role, scope).includes('SELESAIKAN')) {
      throw new ApiError({ status: 403, title: 'Tidak berwenang' })
    }
    const nomor = String(payload.nomor ?? '').trim()
    const tanggal = String(payload.tanggal ?? '')
    const url = String(payload.url ?? '')
    const ukuran = Number(payload.ukuran)
    if (!nomor || !tanggal || !/^data:(application\/pdf|image\/(jpeg|png));/.test(url) || !(ukuran > 0 && ukuran <= 5 * 1024 * 1024)) {
      throw new ApiError({ status: 400, title: 'Nomor, tanggal, dan berkas PDF/JPG/PNG maksimal 5 MB wajib diisi' })
    }
    item.beritaAcara = { nomor, tanggal, url, ukuran, nama: String(payload.nama ?? 'berita-acara'), diunggahPada: nowIso(), diunggahOleh: user.nama }
    return item as T
  }
  const disposalDetail = path.match(/^\/disposals\/([^/]+)$/)
  if (disposalDetail && method === 'GET') {
    const item = disposals.find((d) => d.id === disposalDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'Usulan penghapusan tidak ditemukan' })
    return item as T
  }

  /* ── Inbox & transisi alur kerja gabungan ─────────────────── */
  if (path === '/workflow/summary' && method === 'GET') {
    const user = toAuthUser(usernameFromToken(token))
    const visible: { module: WorkflowModule; item: WorkflowSource }[] = []
    for (const module of Object.keys(WORKFLOW_MODULES) as WorkflowModule[]) {
      for (const item of workflowCollections[module]) {
        if (canSeeWorkflowItem(user, item)) visible.push({ module, item })
      }
    }

    const perStatus = Object.fromEntries(
      WORKFLOW_STATUS_ORDER.map((status) => [status, 0]),
    ) as Record<WorkflowStatus, number>
    const perModule = Object.fromEntries(
      (Object.keys(WORKFLOW_MODULES) as WorkflowModule[]).map((module) => [module, 0]),
    ) as Record<WorkflowModule, number>

    for (const row of visible) {
      perStatus[workflowStatusOf(row.item)] += 1
      perModule[row.module] += 1
    }

    const summary: WorkflowSummary = {
      total: visible.length,
      tugasSaya: visible.filter((row) => isMyWorkflowTask(user, row.module, row.item)).length,
      perStatus,
      perModule,
    }
    return summary as T
  }

  if (path === '/workflow/items' && method === 'GET') {
    const user = toAuthUser(usernameFromToken(token))
    const q = String(query.q ?? '').toLowerCase().trim()
    const status = String(query.status ?? '') as WorkflowStatus | ''
    const moduleFilter = String(query.module ?? '') as WorkflowModule | ''
    const scope = String(query.scope ?? 'all')

    let rows = (Object.keys(WORKFLOW_MODULES) as WorkflowModule[]).flatMap((module) =>
      workflowCollections[module]
        .filter((item) => canSeeWorkflowItem(user, item))
        .map((item) => normalizeWorkflowItem(module, item)),
    )

    if (moduleFilter) rows = rows.filter((item) => item.module === moduleFilter)
    if (status) rows = rows.filter((item) => item.status === status)
    if (q) {
      rows = rows.filter((item) =>
        `${item.nomor} ${item.judul} ${item.skpdNama ?? ''} ${WORKFLOW_MODULES[item.module].label}`
          .toLowerCase()
          .includes(q),
      )
    }
    if (scope === 'mine') rows = rows.filter((item) => isMyWorkflowTask(user, item.module, findWorkflowItem(item.module, item.id)))

    const sorted = sortBy(rows, query.sort ?? 'diperbaruiPada,desc', 'nomor')
    return paginate(sorted, query) as T
  }

  const workflowDetail = path.match(/^\/workflow\/items\/([A-Z]+)\/([^/]+)$/)
  if (workflowDetail && method === 'GET') {
    const module = workflowDetail[1]
    if (!isWorkflowModule(module)) throw new ApiError({ status: 404, title: 'Modul alur kerja tidak dikenal' })
    const user = toAuthUser(usernameFromToken(token))
    const item = findWorkflowItem(module, workflowDetail[2])
    if (!canSeeWorkflowItem(user, item)) {
      throw new ApiError({ status: 403, title: 'Dokumen berada di luar kewenangan SKPD Anda' })
    }
    return normalizeWorkflowItem(module, item) as T
  }

  const workflowTransition = path.match(/^\/workflow\/([A-Z]+)\/([^/]+)$/)
  if (workflowTransition && (method === 'PATCH' || method === 'POST')) {
    const module = workflowTransition[1]
    if (!isWorkflowModule(module)) throw new ApiError({ status: 404, title: 'Modul alur kerja tidak dikenal' })
    const action = String(payload.action ?? '') as WorkflowAction
    if (!Object.prototype.hasOwnProperty.call(WORKFLOW_ACTIONS, action)) {
      throw new ApiError({ status: 400, title: 'Aksi alur kerja tidak dikenal' })
    }

    const item = findWorkflowItem(module, workflowTransition[2])
    const user = toAuthUser(usernameFromToken(token))
    const currentStatus = workflowStatusOf(item)
    if (!canTransition(user.role, {
      module,
      status: currentStatus,
      action,
      recordSkpd: item.skpdNama,
      userSkpd: user.skpdNama,
    })) {
      throw new ApiError({
        status: 403,
        title: 'Aksi tidak diizinkan',
        detail: `Peran ${user.role} tidak dapat melakukan ${action} pada status ${currentStatus}.`,
      })
    }

    const catatan = String(payload.catatan ?? '').trim()
    if (transitionNoteRequired(action) && !catatan) {
      throw new ApiError({ status: 400, title: 'Alasan penolakan wajib diisi' })
    }

    // Diterapkan sebelum status berubah agar penolakan tidak meninggalkan data setengah jadi.
    if (module === 'PEMELIHARAAN' && action === 'SELESAIKAN') selesaikanPemeliharaan(item.id, user.nama)
    if (module === 'PENGHAPUSAN' && action === 'SELESAIKAN') selesaikanPenghapusan(item.id, user.nama)

    const target = transitionTarget(action)
    assignWorkflowStatus(module, item, target)
    if (action === 'AJUKAN') {
      item.diajukanOleh = user.nama
      item.diajukanPada = nowIso()
    }
    if (action === 'SETUJUI') {
      item.disetujuiOleh = user.nama
      item.disetujuiPada = nowIso()
    }
    if (action === 'TOLAK') item.catatanWorkflow = catatan
    item.workflowHistory = [
      ...(item.workflowHistory ?? []),
      createHistoryEntry({
        action,
        from: currentStatus,
        to: target,
        oleh: user.nama,
        role: user.role,
        catatan,
      }),
    ]
    syncOperationalStatus(module, item, target)
    return normalizeWorkflowItem(module, item) as T
  }

  /* ─────────────────────── Kodefikasi Barang (Permendagri 108/2016) ─────────────────────── */
  if (path.startsWith('/kodefikasi-barang')) {
    const { role } = toAuthUser(usernameFromToken(token))
    const hasil = mockKodefikasi(method, path, payload, query, role)
    return (Array.isArray(hasil) && path === '/kodefikasi-barang' ? paginate(hasil, query) : hasil) as T
  }

  if (path.startsWith('/inventory/')) {
    const user = toAuthUser(usernameFromToken(token))
    const hasil = mockOpname(method, path, payload, query, user)
    if (!Array.isArray(hasil)) return hasil as T
    const urutan = path === '/inventory/rooms' ? 'terakhirOpname,desc' : 'deadline,asc'
    return paginate(sortBy(hasil, query.sort ?? urutan, 'id' as never), query) as T
  }

  /* ── Master data ─────────────────────────────────────────── */
  if (path === '/master/locations' && method === 'POST') {
    const input = payload as unknown as LocationCreate
    if (!input.nama?.trim() || !input.skpdNama?.trim() || !input.jenis) {
      throw new ApiError({ status: 400, title: 'Data lokasi belum lengkap', detail: 'Nama, SKPD, dan jenis lokasi wajib diisi.' })
    }
    let koordinat: LocationCreate['koordinat']
    try {
      koordinat = parseLocationCoordinates(input.koordinat?.lat, input.koordinat?.lng)
    } catch (err) {
      throw new ApiError({ status: 400, title: 'Koordinat lokasi tidak valid', detail: (err as Error).message })
    }
    const unit = input.unitId ? unitOrganisasi.find((u) => u.id === input.unitId) : undefined
    if (input.unitId && (!unit || skpdDariUnit(unit.kode)?.nama !== input.skpdNama)) {
      throw new ApiError({ status: 400, title: 'Unit kuasa bukan milik SKPD yang dipilih' })
    }
    const created = {
      ...input,
      id: `loc-${String(locations.length + 1).padStart(3, '0')}`,
      alamat: input.alamat?.trim() ?? '',
      koordinat,
    }
    isiUnitLokasi(created)
    locations.push(created)
    return created as T
  }
  if (path === '/master/funding-sources' && method === 'POST') {
    const input = payload as unknown as FundingSourceCreate
    const dianggarkan = berpagu(input.jenis)
    const paguSah = !dianggarkan || (Number.isFinite(input.pagu) && input.pagu > 0)
    if (!input.kode?.trim() || !input.nama?.trim() || !Number.isInteger(input.tahun) || !(input.jenis in CARA_PEROLEHAN_LABEL) || !paguSah) {
      throw new ApiError({ status: 400, title: 'Data sumber dana belum lengkap', detail: 'Kode, nama, tahun, dan cara perolehan wajib diisi. Sumber yang dianggarkan juga wajib punya pagu.' })
    }
    if (fundingSources.some((item) => item.kode.toLowerCase() === input.kode.trim().toLowerCase() && item.tahun === input.tahun)) {
      throw new ApiError({ status: 409, title: 'Kode sumber dana untuk tahun tersebut sudah digunakan' })
    }
    const created = { ...input, pagu: dianggarkan ? input.pagu : 0, realisasi: 0, id: `fd-${Date.now().toString(36)}` }
    fundingSources.push(created)
    return created as T
  }
  if (path === '/master/komptabilitas' && method === 'PUT') {
    const ambang = num(payload.ambangNilai, NaN)
    if (!Number.isFinite(ambang) || ambang < 0) {
      throw new ApiError({
        status: 400,
        title: 'Ambang nilai tidak valid',
        detail: 'Ambang nilai harus berupa angka nol atau lebih.',
      })
    }
    const rawAturan = (payload.aturan ?? {}) as Record<string, unknown>
    const validMode = ['OTOMATIS', 'INTRAKOMPTABEL', 'EKSTRAKOMPTABEL']
    const aturan = { ...komptabilitasConfig.aturan }
    for (const kib of Object.keys(KIB_REF) as KibCode[]) {
      const mode = String(rawAturan[kib] ?? aturan[kib])
      if (!validMode.includes(mode)) {
        throw new ApiError({ status: 400, title: `Aturan komptabilitas KIB ${kib} tidak valid` })
      }
      aturan[kib] = mode as KomptabilitasConfig['aturan'][KibCode]
    }
    const matriks = payload.pemeliharaanMatriks as MatriksPemeliharaanPerKib | undefined
    if (matriks) {
      for (const kib of KIB_PEMELIHARAAN) {
        const galat = galatMatriks(matriks[kib])
        if (galat) throw new ApiError({ status: 400, title: `Matriks pemeliharaan KIB ${kib}: ${galat}` })
      }
      komptabilitasConfig.pemeliharaanMatriks = structuredClone(matriks)
    }
    komptabilitasConfig.ambangNilai = bulatSen(ambang)
    komptabilitasConfig.aturan = aturan
    komptabilitasConfig.diperbaruiPada = nowIso()
    komptabilitasConfig.diperbaruiOleh = usernameFromToken(token)
    return komptabilitasConfig as T
  }
  if (path.startsWith('/master/umur-ekonomis')) {
    return mockUmurEkonomis(method, path, payload, toAuthUser(usernameFromToken(token))) as T
  }
  if (path === '/master/komptabilitas') return komptabilitasConfig as T
  if (path === '/master/skpd') return paginate([...skpdList].sort((a, b) => a.kode.localeCompare(b.kode)), query) as T
  if (path === '/master/locations') return paginate(locations, query) as T
  if (path === '/master/funding-sources') {
    const realisasi = realisasiSumberDana()
    return fundingSources.map((f) => ({ ...f, realisasi: realisasi.get(`${f.nama}|${f.tahun}`) ?? 0 })) as T
  }
  if (path === '/master/kib') {
    const jumlah: Record<string, number> = {}
    for (const a of assets) jumlah[a.kib] = (jumlah[a.kib] ?? 0) + 1
    return Object.entries(KIB_REF).map(([letter, ref]) => ({ ...ref, jumlah: jumlah[letter] ?? 0 })) as T
  }

  /* ── Pengguna ────────────────────────────────────────────── */
  if (path === '/users' && method === 'GET') {
    return paginate(listModule(users as (typeof users[number] & { status?: string })[], 'nama,asc'), query) as T
  }

  const pastikanBolehKelola = (peranDiberikan?: string) => {
    const detail = alasanTolakKelola(toAuthUser(usernameFromToken(token)).role, peranDiberikan)
    if (detail) throw new ApiError({ status: 403, title: 'Tidak berwenang mengelola pengguna', detail })
  }
  if (/^\/users(\/|$)/.test(path) && method !== 'GET') pastikanBolehKelola()

  if (path === '/users' && method === 'POST') {
    const input = payload as unknown as UserCreate
    const nama = input.nama?.trim() ?? ''
    const username = input.username?.trim() ?? ''
    if (!nama || !username) {
      throw new ApiError({ status: 400, title: 'Data pengguna belum lengkap', detail: 'Nama lengkap dan username wajib diisi.' })
    }
    if (!input.role) {
      throw new ApiError({ status: 400, title: 'Peran pengguna belum dipilih' })
    }
    pastikanBolehKelola(input.role)
    if (users.some((item) => item.username.toLowerCase() === username.toLowerCase())) {
      throw new ApiError({ status: 409, title: 'Username sudah digunakan', detail: `Username ${username} sudah dipakai pengguna lain.` })
    }
    const created = {
      id: `usr-${Date.now()}`,
      nama,
      nip: input.nip?.trim() ?? '',
      username,
      email: input.email?.trim() ?? '',
      role: input.role,
      skpdNama: input.skpdNama?.trim() ?? '',
      aktif: input.aktif ?? true,
    }
    users.unshift(created)
    userPasswords[username] = 'pengguna123'
    harusGanti.add(username)
    return { ...created, passwordSementara: 'pengguna123' } as T
  }

  const pastikanBolehNonaktif = (target: { id: string; role: string }) => {
    const pelaku = toAuthUser(usernameFromToken(token))
    const detail = alasanTolakNonaktif(pelaku.role, target.role, target.id === pelaku.id)
    if (detail) throw new ApiError({ status: 403, title: 'Akun tidak bisa dinonaktifkan', detail })
  }

  const pastikanBolehSentuh = (target: { role: string }) => {
    const detail = alasanTolakSentuh(toAuthUser(usernameFromToken(token)).role, target.role)
    if (detail) throw new ApiError({ status: 403, title: 'Akun tidak bisa diubah', detail })
  }

  const userStatus = path.match(/^\/users\/([^/]+)\/status$/)
  if (userStatus && (method === 'PATCH' || method === 'POST')) {
    const user = users.find((u) => u.id === userStatus[1])
    if (!user) throw new ApiError({ status: 404, title: 'Pengguna tidak ditemukan' })
    if (!payload.aktif) pastikanBolehNonaktif(user)
    pastikanBolehSentuh(user)
    user.aktif = Boolean(payload.aktif)
    if (!user.aktif) cabutSesi(user.id, 'SESI_AKUN_NONAKTIF')
    return user as T
  }

  const userReset = path.match(/^\/users\/([^/]+)\/reset-password$/)
  if (userReset && method === 'POST') {
    return mockResetPassword(userReset[1], toAuthUser(usernameFromToken(token))) as T
  }

  const userMatch = path.match(/^\/users\/([^/]+)$/)
  if (userMatch) {
    const user = users.find((u) => u.id === userMatch[1])
    if (!user) throw new ApiError({ status: 404, title: 'Pengguna tidak ditemukan' })

    if (method === 'PUT' || method === 'PATCH') {
      const input = payload as unknown as UserUpdate
      // Diperiksa sebelum ada perubahan, memakai peran akun saat ini.
      if (input.aktif !== undefined && !input.aktif) pastikanBolehNonaktif(user)
      pastikanBolehSentuh(user)
      if (input.role !== undefined) pastikanBolehKelola(input.role)
      if (input.nama !== undefined) {
        const nama = String(input.nama).trim()
        if (!nama) throw new ApiError({ status: 400, title: 'Nama pengguna tidak boleh kosong' })
        user.nama = nama
      }
      if (input.username !== undefined) {
        const username = String(input.username).trim()
        if (!username) throw new ApiError({ status: 400, title: 'Username tidak boleh kosong' })
        if (users.some((item) => item.id !== user.id && item.username.toLowerCase() === username.toLowerCase())) {
          throw new ApiError({ status: 409, title: 'Username sudah digunakan', detail: `Username ${username} sudah dipakai pengguna lain.` })
        }
        if (user.username !== username) {
          userPasswords[username] = userPasswords[user.username] ?? 'pengguna123'
          delete userPasswords[user.username]
          if (harusGanti.delete(user.username)) harusGanti.add(username)
          user.username = username
        }
      }
      if (input.nip !== undefined) user.nip = String(input.nip).trim()
      if (input.email !== undefined) user.email = String(input.email).trim()
      if (input.role !== undefined) user.role = input.role
      if (input.skpdNama !== undefined) user.skpdNama = String(input.skpdNama).trim()
      if (input.aktif !== undefined) {
        user.aktif = Boolean(input.aktif)
        if (!user.aktif) cabutSesi(user.id, 'SESI_AKUN_NONAKTIF')
      }
      return user as T
    }

    if (method === 'DELETE') {
      const pelaku = toAuthUser(usernameFromToken(token))
      const detail = alasanTolakHapus(pelaku.role, user.role, user.id === pelaku.id)
      if (detail) throw new ApiError({ status: 403, title: 'Akun tidak bisa dihapus', detail })
      const index = users.findIndex((item) => item.id === user.id)
      if (index >= 0) users.splice(index, 1)
      delete userPasswords[user.username]
      return undefined as T
    }
  }

  /* ── Laporan ──────────────────────────────────────────────
   * Mutasi difilter memakai filter aset yang sama agar laporan konsisten
   * dengan daftar aset. Saat backend Spring Boot siap, endpoint ini dapat
   * diganti dengan proyeksi laporan tanpa mengubah kontrak frontend. */
  if (path === '/reports/mutations' && method === 'GET') return mutasiLaporan(query) as T

  if (path === '/reports/dokumen' && method === 'GET') {
    const teks = (nama: string) => String(query[nama] ?? '') || undefined
    const jenis = (teks('jenis') ?? 'REKAP_BMD') as LaporanJenis
    const filter: LaporanFilter = {
      skpdId: teks('skpdId'), kib: teks('kib'), tahun: teks('tahun'), tahunDari: teks('tahunDari'),
      tahunSampai: teks('tahunSampai'), tahunPelaporan: teks('tahunPelaporan'), dari: teks('dari'), sampai: teks('sampai'),
    }
    const user = toAuthUser(usernameFromToken(token))
    let pejabat: PejabatDaerah | undefined
    try {
      pejabat = (mockSetupRequest('GET', '/settings/instansi', {}, user.role) as PengaturanInstansi).pejabat
    } catch {
      pejabat = undefined
    }
    // Rentang tahun perolehan pada laporan penyusutan menggantikan filter satu tahun.
    const tahunAset = jenis === 'PENYUSUTAN' && (filter.tahunDari || filter.tahunSampai) ? undefined : filter.tahun
    return buildLaporan(jenis, {
      assets: filterAssets({ skpdId: filter.skpdId, kib: filter.kib, tahun: tahunAset }),
      mutations: mutasiLaporan({ skpdId: filter.skpdId, kib: filter.kib, tahun: filter.tahun, dari: filter.dari, sampai: filter.sampai }),
      opname: mockOpname('GET', '/inventory/opname', {}, {}, user) as OpnameSession[],
      utilizations,
      disposals,
      maintenance: maintenances,
      skpdList,
      pejabat,
      filter,
      generatedAt: new Date(),
      batasBaris: BATAS_BARIS_LAPORAN,
    }) as T
  }

  /* ── Ekspor (dummy) ──────────────────────────────────────── */
  if (path === '/reports/export') {
    return { url: '#', message: 'Berkas laporan dibuat (mode demo).' } as T
  }

  throw new ApiError({
    status: 404,
    title: 'Endpoint tidak ditemukan',
    detail: `Mock API belum memiliki handler untuk ${method} ${path}.`,
  })
}

/** Satu pengajuan mutasi dan satu reklasifikasi berjalan, dibuat lewat jalur yang sama dengan pengguna. */
function semaiPengajuan(): void {
  const pengurus = users.find((u) => u.username === 'pengurus')
  if (!pengurus) return
  const bebas = (a: Asset) =>
    a.skpdNama === pengurus.skpdNama && a.kib === 'B' && a.status === 'AKTIF' && !disposals.some((d) => d.asetId === a.id)
  const dipindah = assets.find((a) => bebas(a) && a.kondisi === 'BAIK')
  const rusak = assets.find((a) => bebas(a) && a.kondisi === 'RUSAK_BERAT')
    ?? assets.find((a) => bebas(a) && a.kondisi === 'RUSAK_RINGAN' && a !== dipindah)
  const token = buatToken(pengurus)
  const kirim = (path: string, body: unknown) => void mockRequest({ method: 'POST', path, body, token })
  if (dipindah) {
    kirim('/mutasi', {
      jenis: 'INTERNAL', assetIds: [dipindah.id], skpdId: dipindah.skpdId, lokasiId: dipindah.lokasiId,
      ruangan: 'Ruang Pelayanan', tanggal: hariIni(), alasan: 'Penataan ulang ruang kerja',
    })
  }
  if (rusak) {
    kirim('/reklasifikasi', {
      assetId: rusak.id, sebab: 'RUSAK_BERAT', tujuan: 'ASET_LAINNYA',
      dokumen: { jenis: 'Berita acara pemeriksaan perubahan kondisi fisik', nomor: 'BA/RB/001', tanggal: hariIni() },
    })
  }
}
semaiPengajuan()

export type { AssetMutation, Disposal, Maintenance, Procurement, RkbmdItem, Utilization }



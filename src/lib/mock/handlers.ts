/**
 * Mock API: mensimulasikan kontrak REST backend Spring Boot.
 * Aktif hanya ketika VITE_USE_MOCK=true.
 */
import { config } from '$lib/config'
import type {
  Asset,
  AssetDocument,
  AssetMutation,
  AuthUser,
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
  RkbmdItem,
  SkpdCreate,
  Utilization,
  WorkflowAction,
  WorkflowHistoryEntry,
  WorkflowItem,
  WorkflowModule,
  WorkflowStatus,
  WorkflowSummary,
  KodefikasiBarang,
  KodefikasiBarangCreate,
  KodefikasiBarangUpdate,
  KodefikasiImportResult,
  KodefikasiBarangTree,
  KodefikasiLevel,
  TutupBuku,
  TutupBukuAksi,
  TutupBukuPosisi,
  Reklasifikasi,
  ReklasifikasiCreate,
  ReklasifikasiPosisi,
} from '$lib/types'
import { PREFIX_ASET_LAIN, SEBAB_REKLASIFIKASI, kibDariKode, posAset, tujuanSah } from '$lib/reklasifikasi'
import { KIB_MASSAL, KIB_REF, MAKS_JUMLAH_ASET, NILAI_KOMPONEN_KEYS, KODEFIKASI_LEVEL_ORDER, KODEFIKASI_LEVEL_LABEL } from '$lib/types'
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
import {
  aksiTutupBuku,
  pengajuanBerjalan,
  periodeTerkunci,
  posisiBerubah,
  ringkasanTutupBuku,
  tahunTerakhirDitutup,
} from '$lib/tutup-buku'
import { ApiError } from '$lib/api/errors'
import { KIB_PEMELIHARAAN, galatMatriks, hitungTambahanUmur } from '$lib/pemeliharaan'
import { parseLocationCoordinates } from '$lib/location-coordinates'
import type { QueryParams } from '$lib/api/http'
import {
  assets,
  buildSummary,
  disposals,
  fundingSources,
  komptabilitasConfig,
  kodefikasiBarang,
  locations,
  maintenances,
  mutations,
  opnameSessions,
  procurements,
  rkbmds,
  roomInventories,
  skpdList,
  userPasswords,
  users,
  utilizations,
} from './db'
import { mockSetupRequest } from './setup'
import { harusGanti, mockGantiPassword, mockResetPassword } from './setup'
import { alasanTolakHapus, alasanTolakKelola, alasanTolakNonaktif, alasanTolakSentuh } from '$lib/user-management-permissions'
import { mockImpor, mockUbahSkpd } from './impor'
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

function filterAssets(query: QueryParams): Asset[] {
  const q = String(query.q ?? '').toLowerCase().trim()
  const kib = String(query.kib ?? '')
  const skpdId = String(query.skpdId ?? '')
  const kondisi = String(query.kondisi ?? '')
  const status = String(query.status ?? '')
  const komptabilitas = String(query.komptabilitas ?? '')
  const tahun = String(query.tahun ?? '')

  return assets.filter((a) => {
    if (q) {
      const haystack = `${a.nama} ${a.kodeRegister} ${a.nibar ?? ''} ${a.skpdNama} ${a.jenis} ${a.lokasiNama}`.toLowerCase()
      if (!haystack.includes(q)) return false
    }
    // kib: A sampai G, LAIN (Aset Lainnya), atau SEJARAH. Aset yang keluar dari pos KIB tidak ikut.
    if (kib && posAset(a) !== kib) return false
    if (skpdId && a.skpdId !== skpdId) return false
    if (kondisi && a.kondisi !== kondisi) return false
    if (status && a.status !== status) return false
    if (komptabilitas && a.komptabilitas !== komptabilitas) return false
    if (tahun && new Date(a.tanggalPerolehan).getFullYear() !== Number(tahun)) return false
    return true
  })
}

const sanitizeKomponen = (value: unknown): NilaiKomponen => {
  const raw = (value ?? {}) as Record<string, unknown>
  const hasil = { ...KOMPONEN_NOL }
  for (const key of NILAI_KOMPONEN_KEYS) {
    const n = Number(raw[key])
    hasil[key] = Number.isFinite(n) && n > 0 ? Math.round(n) : 0
  }
  return hasil
}

const sanitizeDocuments = (value: unknown): AssetDocument[] => {
  if (!Array.isArray(value)) return []
  const jenisValid = ['BAST', 'FAKTUR', 'SERTIFIKAT', 'FOTO', 'BERITA_ACARA', 'LAINNYA']
  return value
    .filter((item): item is Record<string, unknown> => !!item && typeof item === 'object')
    .map((item, index) => {
      const jenis = String(item.jenis ?? 'LAINNYA')
      return {
        id: String(item.id ?? `doc-${Date.now().toString(36)}-${index}`),
        nama: String(item.nama ?? 'Dokumen'),
        jenis: (jenisValid.includes(jenis) ? jenis : 'LAINNYA') as AssetDocument['jenis'],
        url: String(item.url ?? ''),
        ukuran: item.ukuran !== undefined ? Number(item.ukuran) : undefined,
        diunggahPada: String(item.diunggahPada ?? nowIso()),
      }
    })
    .filter((doc) => doc.url)
}

const FIELD_TAMBAHAN = [
  'nibar', 'ruangan', 'kodefikasiId', 'kodeRekening', 'namaRekening',
  'merk', 'tipe', 'platNo', 'noRangka', 'noMesin', 'warnaTnkb', 'tahunPembuatan', 'cc',
  'bertingkat', 'beton', 'statusTanah', 'jumlahLantai',
  'panjangJalan', 'lebarJalan', 'jenisJalan', 'statusJalan', 'warna', 'ukuran', 'bahan',
  'nilaiKontrak', 'pelaksanaKontrak', 'lokasiProyek', 'targetSelesai', 'persentaseKemajuan',
] as const

const tutupBukuList: TutupBuku[] = []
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
  } else if (item.tujuan === 'ASET_LAINNYA') {
    if (item.sebab === 'HILANG') {
      hasil.hilang = { kodefikasiId: aset.kodefikasiId, kodeRekening: aset.kodeRekening, namaRekening: aset.namaRekening, golongan: aset.golongan }
    }
    pakaiKode(kodefikasiBarang.find((k) => k.kode === `${PREFIX_ASET_LAIN}.01`)?.id)
    hasil.posReklasifikasi = 'ASET_LAINNYA'
    if (item.sebab === 'RUSAK_BERAT') hasil.kondisi = 'RUSAK_BERAT'
    hasil.status = 'IDLE'
  } else if (item.tujuan === 'KEMBALI') {
    Object.assign(hasil, aset.hilang)
    hasil.jenis = aset.hilang?.namaRekening ?? aset.jenis
    hasil.hilang = undefined
    hasil.posReklasifikasi = undefined
    hasil.status = 'AKTIF'
  } else if (item.tujuan === 'BERSEJARAH') {
    // Pasal 24 ayat (4): dicatat dalam kuantitas tanpa nilai.
    hasil.posReklasifikasi = 'BERSEJARAH'
    hasil.nilaiPerolehan = 0
    hasil.akumulasiPenyusutan = 0
    hasil.nilaiBuku = 0
    hasil.komponenNilai = undefined
  } else {
    hasil.komptabilitas = aset.komptabilitas === 'EKSTRAKOMPTABEL' ? 'INTRAKOMPTABEL' : 'EKSTRAKOMPTABEL'
  }
  return hasil
}

let registerState: { year: number; seq: number } | null = null

const registerMaxForYear = (year: number): number => {
  const prefix = `REG/${year}/`
  return assets.reduce((max, asset) => {
    if (!asset.kodeRegister.startsWith(prefix)) return max
    const seq = Number(asset.kodeRegister.slice(prefix.length))
    return Number.isFinite(seq) ? Math.max(max, seq) : max
  }, 0)
}

const peekRegisterNumber = (): string => {
  const year = new Date().getFullYear()
  const seq = registerState && registerState.year === year
    ? registerState.seq
    : registerMaxForYear(year)
  return `REG/${year}/${String(seq + 1).padStart(4, '0')}`
}

const takeRegisterNumber = (): string => {
  const year = new Date().getFullYear()
  if (!registerState || registerState.year !== year) {
    registerState = { year, seq: registerMaxForYear(year) }
  }
  registerState.seq += 1
  return `REG/${year}/${String(registerState.seq).padStart(4, '0')}`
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
  const skpdUbah = path.match(/^\/master\/skpd\/([^/]+)$/)
  if ((imporMatch && method === 'POST') || (skpdUbah && method === 'PUT')) {
    const { role } = toAuthUser(usernameFromToken(token))
    if (imporMatch) return mockImpor(imporMatch[1], payload, role) as T
    return mockUbahSkpd(skpdUbah![1], payload, role) as T
  }

  /* ── Health / meta ───────────────────────────────────────── */
  if (path === '/health' || path === '/actuator/health') {
    return {
      status: 'UP',
      mode: 'mock',
      timestamp: nowIso(),
      version: '1.0.0-demo',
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
  if (path.startsWith('/setup') || path === '/settings/instansi') {
    const role = path === '/settings/instansi' ? toAuthUser(usernameFromToken(token)).role : null
    return mockSetupRequest(method, path, payload, role) as T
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
  if (path === '/dashboard/summary') return buildSummary() as T

  /* ── Reklasifikasi ───────────────────────────────────────── */
  if (path === '/reklasifikasi' || path.startsWith('/reklasifikasi/')) {
    const user = toAuthUser(usernameFromToken(token))
    const terikat = ['PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'].includes(user.role)
    const catatan = String(payload.catatan ?? '').trim()
    const tolakAkses = () =>
      new ApiError({ status: 403, title: 'Tidak berwenang', detail: 'Peran atau SKPD Anda tidak berhak melakukan tindakan ini.' })
    const periksaPeriode = (skpdId: string) => {
      const tahun = new Date().getFullYear()
      if (periodeTerkunci(tutupBukuList, skpdId, tahun)) {
        throw new ApiError({ status: 409, title: 'Periode sudah ditutup', detail: `Buku tahun ${tahun} SKPD ini sudah ditutup.` })
      }
    }
    const catat = (item: Reklasifikasi, aksi: TutupBukuAksi) =>
      item.riwayat.push({ at: nowIso(), userId: user.id, oleh: user.nama, role: user.role, aksi, catatan: catatan || undefined })

    if (path === '/reklasifikasi' && method === 'GET') {
      return reklasifikasiList.filter((r) => !terikat || r.skpdNama === user.skpdNama) as T
    }

    if (path === '/reklasifikasi' && method === 'POST') {
      const input = payload as unknown as ReklasifikasiCreate
      const aset = findAsset(String(input.assetId ?? ''))
      if (!aksiTutupBuku(user, aset.skpdNama).includes('AJUKAN')) throw tolakAkses()
      periksaPeriode(aset.skpdId)
      if (!SEBAB_REKLASIFIKASI[input.sebab] || !tujuanSah(aset, input.sebab).includes(input.tujuan)) {
        throw new ApiError({ status: 400, title: 'Penyebab reklasifikasi tidak berlaku untuk aset ini' })
      }
      const dok = input.dokumen
      if (!dok?.jenis || !dok.nomor?.trim() || !dok.tanggal) {
        throw new ApiError({ status: 400, title: 'Dokumen sumber wajib lengkap' })
      }
      if (reklasifikasiList.some((r) => r.assetId === aset.id && pengajuanBerjalan(r))) {
        throw new ApiError({ status: 409, title: 'Aset ini masih punya pengajuan berjalan' })
      }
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
      const aksi = payload.aksi as TutupBukuAksi
      if (!pengajuanBerjalan(item) || aksi === 'AJUKAN' || !aksiTutupBuku(user, item.skpdNama, item).includes(aksi)) {
        throw tolakAkses()
      }
      if (aksi === 'TOLAK') {
        if (!catatan) throw new ApiError({ status: 400, title: 'Alasan penolakan wajib diisi' })
        item.status = 'DITOLAK'
      } else {
        periksaPeriode(item.skpdId)
        const aset = findAsset(item.assetId)
        if (JSON.stringify(posisiAset(aset)) !== JSON.stringify(item.sebelum)) {
          throw new ApiError({ status: 409, title: 'Data aset berubah sejak diajukan', detail: 'Tolak pengajuan ini, lalu ajukan ulang.' })
        }
        if (aksi === 'VERIFIKASI') item.status = 'DIVERIFIKASI'
        else {
          Object.assign(aset, terapkanReklasifikasi(aset, item), { updatedAt: nowIso() })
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
  if (path === '/tutup-buku' || path.startsWith('/tutup-buku/')) {
    const user = toAuthUser(usernameFromToken(token))
    const catatan = String(payload.catatan ?? '').trim()
    const posisi = (skpdId: string): TutupBukuPosisi => {
      const skpd = skpdList.find((s) => s.id === skpdId)
      if (!skpd) throw new ApiError({ status: 404, title: 'SKPD tidak ditemukan' })
      const terakhir = tahunTerakhirDitutup(tutupBukuList, skpdId)
      const tahun = terakhir === undefined ? config.tahunAnggaran : terakhir + 1
      return {
        skpdId,
        skpdNama: skpd.nama,
        tahun,
        ringkasan: ringkasanTutupBuku(assets, skpdId, tahun),
        tahunTerakhirDitutup: terakhir,
        saldoAwal: tutupBukuList.find((t) => t.skpdId === skpdId && t.tahun === terakhir && t.status === 'SELESAI')?.saldoAwal,
        daftar: tutupBukuList.filter((t) => t.skpdId === skpdId),
      }
    }
    const catat = (item: TutupBuku, aksi: TutupBukuAksi) =>
      item.riwayat.push({ at: nowIso(), userId: user.id, oleh: user.nama, role: user.role, aksi, catatan: catatan || undefined })
    const tolakAkses = () =>
      new ApiError({ status: 403, title: 'Tidak berwenang', detail: 'Peran atau SKPD Anda tidak berhak melakukan tindakan ini.' })

    if (path === '/tutup-buku' && method === 'GET') {
      return tutupBukuList.filter(pengajuanBerjalan) as T
    }
    if (path === '/tutup-buku/posisi') return posisi(String(query.skpdId ?? '')) as T

    if (path === '/tutup-buku' && method === 'POST') {
      const p = posisi(String(payload.skpdId ?? ''))
      if (p.daftar.some(pengajuanBerjalan)) {
        throw new ApiError({ status: 409, title: 'Pengajuan masih berjalan', detail: 'Selesaikan atau tolak pengajuan yang ada terlebih dahulu.' })
      }
      if (!aksiTutupBuku(user, p.skpdNama).includes('AJUKAN')) throw tolakAkses()
      if (Number(payload.tahun) !== p.tahun || p.tahun > config.tahunAnggaran) {
        throw new ApiError({ status: 409, title: 'Tahun belum dapat ditutup', detail: 'Hanya tahun anggaran berjalan atau tahun sebelumnya yang dapat ditutup.' })
      }
      const item: TutupBuku = {
        id: `tb-${p.tahun}-${tutupBukuList.length + 1}`,
        tahun: p.tahun,
        skpdId: p.skpdId,
        skpdNama: p.skpdNama,
        status: 'DIAJUKAN',
        ringkasan: p.ringkasan,
        riwayat: [],
      }
      catat(item, 'AJUKAN')
      tutupBukuList.unshift(item)
      return item as T
    }

    const itemMatch = path.match(/^\/tutup-buku\/([^/]+)$/)
    if (itemMatch && method === 'PATCH') {
      const item = tutupBukuList.find((t) => t.id === itemMatch[1])
      if (!item) throw new ApiError({ status: 404, title: 'Pengajuan tidak ditemukan' })
      const aksi = payload.aksi as TutupBukuAksi
      if (!pengajuanBerjalan(item) || aksi === 'AJUKAN' || !aksiTutupBuku(user, item.skpdNama, item).includes(aksi)) {
        throw tolakAkses()
      }
      if (aksi === 'TOLAK') {
        if (!catatan) throw new ApiError({ status: 400, title: 'Alasan penolakan wajib diisi' })
        item.status = 'DITOLAK'
      } else {
        if (posisiBerubah(item.ringkasan, ringkasanTutupBuku(assets, item.skpdId, item.tahun))) {
          throw new ApiError({ status: 409, title: 'Data aset berubah sejak diajukan', detail: 'Tolak pengajuan ini, lalu ajukan ulang dengan posisi terbaru.' })
        }
        if (aksi === 'VERIFIKASI') item.status = 'DIVERIFIKASI'
        else {
          item.status = 'SELESAI'
          item.saldoAwal = {
            tahun: item.tahun + 1,
            nilai: item.ringkasan.totalNilaiPerolehan,
            jumlahAset: item.ringkasan.jumlahAset,
          }
        }
      }
      catat(item, aksi)
      return item as T
    }
    throw new ApiError({ status: 404, title: 'Endpoint tidak ditemukan' })
  }

  if (path === '/assets' && method === 'GET') {
    const filtered = filterAssets(query)
    const sorted = sortBy(filtered, query.sort ?? 'updatedAt,desc', 'updatedAt')
    return paginate(sorted, query) as T
  }

  if (path === '/assets/next-register' && method === 'GET') {
    return { kodeRegister: peekRegisterNumber() } as T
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
      umurEkonomis: num(payload.umurEkonomis, 5),
      masaManfaatSisa: num(payload.umurEkonomis, 5),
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
    return created
  }

  const pastikanPeriodeTerbuka = (skpdId: string, tanggal: string): void => {
    const tahun = new Date(tanggal).getFullYear()
    if (periodeTerkunci(tutupBukuList, skpdId, tahun)) {
      throw new ApiError({
        status: 409,
        title: 'Periode sudah ditutup',
        detail: `Buku tahun ${tahun} untuk SKPD ini sudah ditutup. Data perolehan pada periode tersebut tidak dapat diubah.`,
        fieldErrors: { tanggalPerolehan: `Tahun ${tahun} sudah tutup buku.` },
      })
    }
  }

  if (path === '/assets' && method === 'POST') {
    const created = buatAset(payload)
    pastikanPeriodeTerbuka(created.skpdId, created.tanggalPerolehan)
    created.kodeRegister = takeRegisterNumber()
    assets.unshift(created)
    return created as T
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
    pastikanPeriodeTerbuka(items[0].skpdId, items[0].tanggalPerolehan)
    items.forEach((item, i) => {
      item.id = `${item.id}-${i + 1}`
      item.kodeRegister = takeRegisterNumber()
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
      return list as T
    }
    if (method === 'GET') return asset as T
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
      const allowed = [
        'nama', 'kib', 'golongan', 'jenis', 'skpdId', 'skpdNama', 'unitKerja', 'lokasiId', 'lokasiNama',
        'ruangan', 'alamat', 'kondisi', 'status', 'caraPerolehan', 'sumberDana', 'nomorDokumen',
        'tanggalDokumen', 'komptabilitas', 'pengurusBarang', 'penanggungJawab', 'spesifikasi',
        'umurEkonomis', 'nilaiPerolehan', 'luas', 'koordinat', 'tanggalPerolehan',
        ...FIELD_TAMBAHAN,
      ] as const
      const nilaiBaru = payload.komponenNilai !== undefined
        ? hitungNilaiPerolehan(sanitizeKomponen(payload.komponenNilai))
        : Number(payload.nilaiPerolehan ?? asset.nilaiPerolehan)
      const tanggalBaru = String(payload.tanggalPerolehan ?? asset.tanggalPerolehan)
      const skpdBaru = String(payload.skpdId ?? asset.skpdId)
      const hariSama = new Date(tanggalBaru).toDateString() === new Date(asset.tanggalPerolehan).toDateString()
      // Pada periode tertutup hanya data non-nilai (lokasi, kondisi, dsb.) yang boleh berubah.
      if (nilaiBaru !== asset.nilaiPerolehan || !hariSama || skpdBaru !== asset.skpdId) {
        pastikanPeriodeTerbuka(asset.skpdId, asset.tanggalPerolehan)
        pastikanPeriodeTerbuka(skpdBaru, tanggalBaru)
      }
      for (const key of allowed) {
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
        asset.nilaiPerolehan = total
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
      asset.nilaiBuku = Math.max(0, asset.nilaiPerolehan - asset.akumulasiPenyusutan)
      return asset as T
    }
    if (method === 'DELETE') {
      pastikanPeriodeTerbuka(asset.skpdId, asset.tanggalPerolehan)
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
    pastikanPeriodeTerbuka(aset.skpdId, aset.tanggalPerolehan)
    const { tambahTahun } = hitungTambahanUmur(aset, kerja.biaya, komptabilitasConfig.pemeliharaanMatriks)
    aset.nilaiPerolehan += kerja.biaya
    if (aset.komponenNilai) aset.komponenNilai = { ...aset.komponenNilai, lainnya: aset.komponenNilai.lainnya + kerja.biaya }
    aset.nilaiBuku = Math.max(0, aset.nilaiPerolehan - aset.akumulasiPenyusutan)
    aset.umurEkonomis += tambahTahun
    aset.masaManfaatSisa = (aset.masaManfaatSisa ?? 0) + tambahTahun
    aset.updatedAt = nowIso()
    kerja.nilaiTambahan = kerja.biaya
    kerja.umurTambahan = tambahTahun
    mutations.unshift({
      id: `mut-${kerja.id}`,
      assetId: aset.id,
      tanggal: nowIso(),
      jenis: 'PEMELIHARAAN',
      keterangan: `${kerja.nomor}: nilai bertambah sebesar biaya, masa manfaat +${tambahTahun} tahun`,
      nilai: kerja.biaya,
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

  if (path === '/procurements') return paginate(listModule(procurements, 'mulai,desc', true), query) as T
  const procurementDetail = path.match(/^\/procurements\/([^/]+)$/)
  if (procurementDetail && method === 'GET') {
    const item = procurements.find((r) => r.id === procurementDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'Paket pengadaan tidak ditemukan' })
    return item as T
  }

  if (path === '/utilizations') return paginate(listModule(utilizations, 'periodeMulai,desc', true), query) as T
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

  if (path === '/maintenances') return paginate(listModule(maintenances, 'dibuatPada,desc', true), query) as T
  const maintenanceDetail = path.match(/^\/maintenances\/([^/]+)$/)
  if (maintenanceDetail && method === 'GET') {
    const item = maintenances.find((r) => r.id === maintenanceDetail[1])
    if (!item) throw new ApiError({ status: 404, title: 'Pekerjaan pemeliharaan tidak ditemukan' })
    return item as T
  }

  if (path === '/disposals') return paginate(listModule(disposals, 'tanggalUsulan,desc'), query) as T

  const disposalStatus = path.match(/^\/disposals\/([^/]+)\/status$/)
  if (disposalStatus && (method === 'PATCH' || method === 'POST')) {
    const item = disposals.find((d) => d.id === disposalStatus[1])
    if (!item) throw new ApiError({ status: 404, title: 'Usulan penghapusan tidak ditemukan' })
    item.status = String(payload.status ?? 'DIAJUKAN') as WorkflowStatus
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

  /* ── Penatausahaan ───────────────────────────────────────── */
    /* ─────────────────────── Kodefikasi Barang (Permendagri 108/2016) ─────────────────────── */
  if (path === '/kodefikasi-barang' && method === 'GET') {
    const q = String(query.q ?? '').toLowerCase().trim()
    const level = String(query.level ?? '')
    const parentId = String(query.parentId ?? '')
    const aktif = String(query.aktif ?? '')
    let filtered = kodefikasiBarang.filter((item) => {
      if (q && !item.kode.toLowerCase().includes(q) && !item.nama.toLowerCase().includes(q)) return false
      if (level && item.level !== level) return false
      if (parentId && item.parentId !== parentId) return false
      if (aktif !== '' && String(item.aktif) !== aktif) return false
      return true
    })
    filtered = sortBy(filtered, query.sort ?? 'kode,asc', 'kode')
    return paginate(filtered, query) as T
  }

  if (path === '/kodefikasi-barang/tree' && method === 'GET') {
    const roots = kodefikasiBarang.filter((item) => !item.parentId)
    const byParent = new Map<string, KodefikasiBarang[]>()
    for (const item of kodefikasiBarang) {
      if (item.parentId) {
        const children = byParent.get(item.parentId) ?? []
        children.push(item)
        byParent.set(item.parentId, children)
      }
    }
    const buildTree = (item: KodefikasiBarang): KodefikasiBarangTree => ({
      ...item,
      children: (byParent.get(item.id) ?? []).map(buildTree),
    })
    return roots.map(buildTree) as T
  }

  if (path === '/kodefikasi-barang/levels' && method === 'GET') {
    return KODEFIKASI_LEVEL_ORDER.map((level, index) => ({
      level,
      label: KODEFIKASI_LEVEL_LABEL[level],
      index,
    })) as T
  }

  const kodefikasiPath = path.match(/^\/kodefikasi-barang\/([^/]+)$/)
  if (kodefikasiPath && method === 'GET') {
    const item = kodefikasiBarang.find((k) => k.id === kodefikasiPath[1])
    if (!item) throw new ApiError({ status: 404, title: 'Kodefikasi tidak ditemukan' })
    return item as T
  }

  if (kodefikasiPath && (method === 'PUT' || method === 'PATCH')) {
    const item = kodefikasiBarang.find((k) => k.id === kodefikasiPath[1])
    if (!item) throw new ApiError({ status: 404, title: 'Kodefikasi tidak ditemukan' })
    const updates = payload as unknown as KodefikasiBarangUpdate
    if (updates.parentId !== undefined && updates.parentId === item.id) {
      throw new ApiError({ status: 400, title: 'Tidak dapat menjadi parent dari diri sendiri' })
    }
    Object.assign(item, updates)
    item.updatedAt = nowIso()
    return item as T
  }

  if (path === '/kodefikasi-barang' && method === 'POST') {
    const input = payload as unknown as KodefikasiBarangCreate
    if (!input.kode?.trim() || !input.nama?.trim() || !input.level) {
      throw new ApiError({ status: 400, title: 'Kode, nama, dan level wajib diisi.' })
    }
    if (kodefikasiBarang.some((k) => k.kode === input.kode)) {
      throw new ApiError({ status: 409, title: 'Kode rekening sudah digunakan.' })
    }
    if (input.parentId && !kodefikasiBarang.some((k) => k.id === input.parentId)) {
      throw new ApiError({ status: 400, title: 'Parent tidak ditemukan.' })
    }
    const parent = input.parentId ? kodefikasiBarang.find((k) => k.id === input.parentId) : null
    const parentPath = parent ? parent.path : ''
    const path = parentPath ? parentPath + '/' + input.kode : input.kode
    const levelIndex = KODEFIKASI_LEVEL_ORDER.indexOf(input.level)
    const maxLevelIndex = KODEFIKASI_LEVEL_ORDER.length - 1
    const isLeaf = levelIndex === maxLevelIndex
    const now = nowIso()
    const created: KodefikasiBarang = {
      id: `kfb-${Date.now()}`,
      kode: input.kode,
      nama: input.nama,
      level: input.level,
      parentId: input.parentId ?? null,
      path,
      isLeaf,
      aktif: input.aktif ?? true,
      uraian: input.uraian,
      satuan: input.satuan,
      createdAt: now,
      updatedAt: now,
      createdBy: 'Sistem',
    }
    kodefikasiBarang.push(created)
    return created as T
  }

  if (path.match(/^\/kodefikasi-barang\/([^/]+)$/) && method === 'DELETE') {
    const id = path.match(/^\/kodefikasi-barang\/([^/]+)$/)![1]
    const item = kodefikasiBarang.find((k) => k.id === id)
    if (!item) throw new ApiError({ status: 404, title: 'Kodefikasi tidak ditemukan' })
    const hasChildren = kodefikasiBarang.some((k) => k.parentId === id)
    if (hasChildren) {
      throw new ApiError({ status: 400, title: 'Tidak dapat menghapus kodefikasi yang masih memiliki anak.' })
    }
    const idx = kodefikasiBarang.findIndex((k) => k.id === id)
    kodefikasiBarang.splice(idx, 1)
    return undefined as T
  }

  if (path === '/kodefikasi-barang/export' && method === 'GET') {
    const lines: string[] = []
    lines.push('id,kode,nama,level,parentId,path,isLeaf,aktif,uraian,satuan,createdAt,updatedAt,createdBy')
    for (const item of kodefikasiBarang) {
      lines.push([
        item.id,
        item.kode,
        `"${item.nama.replace(/"/g, '""')}"`,
        item.level,
        item.parentId ?? '',
        item.path,
        item.isLeaf,
        item.aktif,
        item.uraian ?? '',
        item.satuan ?? '',
        item.createdAt,
        item.updatedAt,
        item.createdBy ?? '',
      ].join(','))
    }
    return { csv: lines.join('\n'), filename: `kodefikasi-barang-${new Date().toISOString().slice(0, 10)}.csv` } as T
  }

  if (path === '/kodefikasi-barang/import' && method === 'POST') {
    const csv = String(payload.csv ?? '')
    const rows = csv.split('\n').filter((line, i) => i > 0 && line.trim())
    const errors: Array<{ baris: number; pesan: string }> = []
    let imported = 0
    let skipped = 0
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const cols = row.split(',')
      if (cols.length < 4) {
        errors.push({ baris: i + 2, pesan: 'Kolom tidak cukup (kode, nama, level, [parentId]).' })
        skipped++
        continue
      }
      const [kode, nama, level] = cols.map((c) => c.replace(/^"|"$/g, '').trim())
      const parentId = cols[3]?.replace(/^"|"$/g, '').trim() || null
      if (!kode || !nama || !level) {
        errors.push({ baris: i + 2, pesan: 'Kode, nama, dan level wajib diisi.' })
        skipped++
        continue
      }
      if (!KODEFIKASI_LEVEL_ORDER.includes(level as KodefikasiBarang['level'])) {
        errors.push({ baris: i + 2, pesan: 'Level tidak valid.' })
        skipped++
        continue
      }
      if (kodefikasiBarang.some((k) => k.kode === kode)) {
        errors.push({ baris: i + 2, pesan: 'Kode duplikat.' })
        skipped++
        continue
      }
      if (parentId && !kodefikasiBarang.some((k) => k.id === parentId)) {
        errors.push({ baris: i + 2, pesan: 'Parent tidak ditemukan.' })
        skipped++
        continue
      }
      const parent = parentId ? kodefikasiBarang.find((k) => k.id === parentId) : null
      const parentPath = parent ? parent.path : ''
      const path = parentPath ? parentPath + '/' + kode : kode
      const levelIndex = KODEFIKASI_LEVEL_ORDER.indexOf(level as KodefikasiLevel)
      const maxLevelIndex = KODEFIKASI_LEVEL_ORDER.length - 1
      const isLeaf = levelIndex === maxLevelIndex
      const now = nowIso()
      kodefikasiBarang.push({
        id: `kfb-${Date.now()}-${i}`,
        kode,
        nama,
        level: level as KodefikasiLevel,
        parentId,
        path,
        isLeaf,
        aktif: true,
        uraian: cols[4]?.replace(/^"|"$/g, '').trim() || undefined,
        satuan: cols[5]?.replace(/^"|"$/g, '').trim() || undefined,
        createdAt: now,
        updatedAt: now,
        createdBy: 'Import CSV',
      })
      imported++
    }
    return { total: rows.length, imported, skipped, errors } as unknown as T
  }

if (path === '/inventory/rooms') return paginate(listModule(roomInventories, 'terakhirOpname,desc'), query) as T
  if (path === '/inventory/opname') return paginate(listModule(opnameSessions, 'deadline,asc'), query) as T

  /* ── Master data ─────────────────────────────────────────── */
  if (path === '/master/skpd' && method === 'POST') {
    const input = payload as unknown as SkpdCreate
    if (!input.kode?.trim() || !input.nama?.trim() || !input.singkatan?.trim()) {
      throw new ApiError({ status: 400, title: 'Data SKPD belum lengkap', detail: 'Kode, nama, dan singkatan wajib diisi.' })
    }
    if (skpdList.some((item) => item.kode.toLowerCase() === input.kode.trim().toLowerCase())) {
      throw new ApiError({ status: 409, title: 'Kode SKPD sudah digunakan' })
    }
    const created = {
      ...input,
      id: `skpd-${String(skpdList.length + 1).padStart(2, '0')}`,
      jumlahAset: 0,
      nilaiAset: 0,
      aktif: true,
    }
    skpdList.push(created)
    return created as T
  }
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
    const created = {
      ...input,
      id: `loc-${String(locations.length + 1).padStart(3, '0')}`,
      alamat: input.alamat?.trim() ?? '',
      koordinat,
    }
    locations.push(created)
    return created as T
  }
  if (path === '/master/funding-sources' && method === 'POST') {
    const input = payload as unknown as FundingSourceCreate
    if (!input.kode?.trim() || !input.nama?.trim() || !Number.isInteger(input.tahun) || input.pagu < 0 || input.realisasi < 0) {
      throw new ApiError({ status: 400, title: 'Data sumber dana belum lengkap', detail: 'Kode, nama, tahun, pagu, dan realisasi harus diisi dengan nilai yang valid.' })
    }
    if (fundingSources.some((item) => item.kode.toLowerCase() === input.kode.trim().toLowerCase() && item.tahun === input.tahun)) {
      throw new ApiError({ status: 409, title: 'Kode sumber dana untuk tahun tersebut sudah digunakan' })
    }
    const created = { ...input, id: `fd-${String(fundingSources.length + 1).padStart(2, '0')}` }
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
    komptabilitasConfig.ambangNilai = Math.round(ambang)
    komptabilitasConfig.aturan = aturan
    komptabilitasConfig.diperbaruiPada = nowIso()
    komptabilitasConfig.diperbaruiOleh = usernameFromToken(token)
    return komptabilitasConfig as T
  }
  if (path === '/master/komptabilitas') return komptabilitasConfig as T
  if (path === '/master/skpd') return paginate(skpdList, query) as T
  if (path === '/master/locations') return paginate(locations, query) as T
  if (path === '/master/funding-sources') return fundingSources as T
  if (path === '/master/kib') {
    return Object.entries(KIB_REF).map(([letter, ref]) => ({
      ...ref,
      jumlah: assets.filter((a) => a.kib === letter).length,
    })) as T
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
  if (path === '/reports/mutations' && method === 'GET') {
    const assetIds = new Set(filterAssets(query).map((asset) => asset.id))
    const dari = String(query.dari ?? '')
    const sampai = String(query.sampai ?? '')
    let list = mutations.filter((mutation) => assetIds.has(mutation.assetId))
    if (dari) list = list.filter((mutation) => mutation.tanggal.slice(0, 10) >= dari)
    if (sampai) list = list.filter((mutation) => mutation.tanggal.slice(0, 10) <= sampai)
    return sortBy(list, query.sort ?? 'tanggal,desc', 'tanggal') as T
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

export type { AssetMutation, Disposal, Maintenance, Procurement, RkbmdItem, Utilization }



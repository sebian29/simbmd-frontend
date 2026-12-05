/**
 * Permukaan API terketik yang dipakai seluruh halaman.
 * Semua path relatif terhadap `VITE_API_PREFIX` (default `/api/v1`).
 */
import { config } from '$lib/config'
import type {
  Asset,
  AssetDocument,
  AssetMutation,
  AuthUser,
  DashboardSummary,
  Disposal,
  FundingSource,
  FundingSourceCreate,
  KomptabilitasConfig,
  Location,
  LocationCreate,
  Maintenance,
  OpnameSession,
  Page,
  PageQuery,
  Procurement,
  RkbmdItem,
  RoomInventory,
  Skpd,
  SkpdCreate,
  SkpdUpdate,
  Utilization,
  AppUser,
  UserCreate,
  UserUpdate,
  WorkflowAction,
  WorkflowItem,
  WorkflowModule,
  WorkflowStatus,
  WorkflowSummary,
  KodefikasiBarang,
  KodefikasiBarangCreate,
  KodefikasiBarangUpdate,
  KodefikasiBarangTree,
  KodefikasiImportResult,
  TutupBuku,
  TutupBukuAksi,
  TutupBukuPosisi,
  Reklasifikasi,
  ReklasifikasiCreate,
} from '$lib/types'
import type { AkunAwal, PengaturanInstansi, SetupStatus } from '$lib/setup'
import type { BarisImpor, HasilImpor, JenisImpor } from '$lib/impor'
import { http } from './http'
import { normalizePage } from './pagination'

export interface SetupRequest extends PengaturanInstansi {
  kodeAktivasi: string
  superAdmin: AkunAwal
  adminBmd: AkunAwal | null
  skpd: SkpdCreate[]
  komptabilitas: Pick<KomptabilitasConfig, 'ambangNilai' | 'aturan' | 'pemeliharaanMatriks'>
}

export interface HealthInfo {
  status: string
  mode?: string
  timestamp?: string
  version?: string
  database?: string
}

export interface KibRefItem {
  kode: string
  nama: string
  singkat: string
  jumlah?: number
}

const toPage = <T>(promise: Promise<unknown>, size: number): Promise<Page<T>> =>
  promise.then((res) => normalizePage<T>(res, size))

const sizeOf = (query: PageQuery): number => Number(query.size) || config.defaultPageSize

export const api = {
  /* ── Kesehatan & meta ─────────────────────────────────── */
  health: () => http.get<HealthInfo>('/health', { auth: false, timeout: 6000 }),

  meta: () => http.get<{ appName: string; tahunAnggaran: number; serverTime: string }>('/meta', { auth: false }),

  /* ── Setup awal & identitas instansi ──────────────────── */
  setup: {
    status: () => http.get<SetupStatus>('/setup/status', { auth: false }),
    verifikasiKode: (kodeAktivasi: string) => http.post<void>('/setup/verifikasi-kode', { kodeAktivasi }, { auth: false }),
    selesaikan: (body: SetupRequest) => http.post<SetupStatus>('/setup', body, { auth: false }),
  },
  settings: {
    instansi: () => http.get<PengaturanInstansi>('/settings/instansi'),
    saveInstansi: (body: PengaturanInstansi) => http.put<PengaturanInstansi>('/settings/instansi', body),
  },

  /* ── Autentikasi ──────────────────────────────────────── */
  auth: {
    me: () => http.get<AuthUser>(config.auth.me),
    gantiPassword: (body: { passwordLama: string; passwordBaru: string }) => http.post<void>('/auth/ganti-password', body),
  },

  /* ── Dashboard ────────────────────────────────────────── */
  dashboard: {
    summary: () => http.get<DashboardSummary>('/dashboard/summary'),
  },

  /* ── Aset / BMD ───────────────────────────────────────── */
  assets: {
    list: (query: PageQuery) =>
      toPage<Asset>(http.get('/assets', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    get: (id: string) => http.get<Asset>(`/assets/${id}`),
    create: (body: Partial<Asset>) => http.post<Asset>('/assets', body),
    createBatch: (aset: Partial<Asset>, jumlah: number) =>
      http.post<{ jumlah: number; items: Asset[] }>('/assets/batch', { jumlah, aset }),
    update: (id: string, body: Partial<Asset>) => http.put<Asset>(`/assets/${id}`, body),
    remove: (id: string) => http.delete<void>(`/assets/${id}`),
    mutations: (id: string) => http.get<AssetMutation[]>(`/assets/${id}/mutations`),
    nextRegister: () => http.get<{ kodeRegister: string }>('/assets/next-register'),
    uploadDocument: (id: string, file: File) =>
      http.upload<AssetDocument>(`/assets/${id}/documents`, file),
  },

  /* ── Perencanaan (RKBMD) ──────────────────────────────── */
  planning: {
    list: (query: PageQuery) =>
      toPage<RkbmdItem>(http.get('/rkbmds', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    get: (id: string) => http.get<RkbmdItem>(`/rkbmds/${id}`),
    create: (body: Partial<RkbmdItem>) => http.post<RkbmdItem>('/rkbmds', body),
    updateStatus: (id: string, status: WorkflowStatus) =>
      http.patch<RkbmdItem>(`/rkbmds/${id}/status`, { status }),
  },

  /* ── Pengadaan ────────────────────────────────────────── */
  procurement: {
    list: (query: PageQuery) =>
      toPage<Procurement>(http.get('/procurements', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    get: (id: string) => http.get<Procurement>(`/procurements/${id}`),
  },

  /* ── Pemanfaatan ──────────────────────────────────────── */
  utilization: {
    list: (query: PageQuery) =>
      toPage<Utilization>(http.get('/utilizations', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    get: (id: string) => http.get<Utilization>(`/utilizations/${id}`),
  },

  /* ── Pemeliharaan ─────────────────────────────────────── */
  maintenance: {
    list: (query: PageQuery) =>
      toPage<Maintenance>(http.get('/maintenances', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    get: (id: string) => http.get<Maintenance>(`/maintenances/${id}`),
    create: (body: Partial<Maintenance>) => http.post<Maintenance>('/maintenances', body),
  },

  /* ── Penghapusan ──────────────────────────────────────── */
  disposal: {
    list: (query: PageQuery) =>
      toPage<Disposal>(http.get('/disposals', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    get: (id: string) => http.get<Disposal>(`/disposals/${id}`),
    updateStatus: (id: string, status: WorkflowStatus) =>
      http.patch<Disposal>(`/disposals/${id}/status`, { status }),
  },

  /* ── Tutup buku tahunan ───────────────────────────────── */
  tutupBuku: {
    berjalan: () => http.get<TutupBuku[]>('/tutup-buku'),
    posisi: (skpdId: string) => http.get<TutupBukuPosisi>('/tutup-buku/posisi', { query: { skpdId } }),
    ajukan: (body: { skpdId: string; tahun: number; catatan?: string }) => http.post<TutupBuku>('/tutup-buku', body),
    tindak: (id: string, aksi: TutupBukuAksi, catatan?: string) =>
      http.patch<TutupBuku>(`/tutup-buku/${id}`, { aksi, catatan }),
  },

  /* ── Reklasifikasi BMD ────────────────────────────────── */
  reklasifikasi: {
    list: () => http.get<Reklasifikasi[]>('/reklasifikasi'),
    ajukan: (body: ReklasifikasiCreate) => http.post<Reklasifikasi>('/reklasifikasi', body),
    tindak: (id: string, aksi: TutupBukuAksi, catatan?: string) =>
      http.patch<Reklasifikasi>(`/reklasifikasi/${id}`, { aksi, catatan }),
  },

  /* ── Alur kerja gabungan ──────────────────────────────── */
  workflow: {
    list: (query: PageQuery) =>
      toPage<WorkflowItem>(http.get('/workflow/items', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    summary: () => http.get<WorkflowSummary>('/workflow/summary'),
    get: (module: WorkflowModule, id: string) =>
      http.get<WorkflowItem>(`/workflow/items/${module}/${id}`),
    transition: (module: WorkflowModule, id: string, action: WorkflowAction, catatan?: string) =>
      http.patch<WorkflowItem>(`/workflow/${module}/${id}`, { action, catatan }),
  },

  /* ── Laporan (sementara disusun di frontend) ──────────── */
  reports: {
    mutations: (query: PageQuery) =>
      http.get<AssetMutation[]>('/reports/mutations', {
        query: query as Record<string, string | number | boolean | undefined>,
      }),
  },

  /* ── Penatausahaan ────────────────────────────────────── */
  inventory: {
    rooms: (query: PageQuery) =>
      toPage<RoomInventory>(http.get('/inventory/rooms', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    opname: (query: PageQuery) =>
      toPage<OpnameSession>(http.get('/inventory/opname', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
  },

  /* ── Master data ──────────────────────────────────────── */
  master: {
    skpd: () =>
      toPage<Skpd>(http.get('/master/skpd', { query: { size: 200 } }), 200).then((p) => p.content),
    locations: () =>
      toPage<Location>(http.get('/master/locations', { query: { size: 300 } }), 300).then((p) => p.content),
    fundingSources: () => http.get<FundingSource[]>('/master/funding-sources'),
    kib: () => http.get<KibRefItem[]>('/master/kib'),
    komptabilitas: () => http.get<KomptabilitasConfig>('/master/komptabilitas'),
    saveKomptabilitas: (body: Pick<KomptabilitasConfig, 'ambangNilai' | 'aturan'> & Partial<Pick<KomptabilitasConfig, 'pemeliharaanMatriks'>>) =>
      http.put<KomptabilitasConfig>('/master/komptabilitas', body),
    createSkpd: (body: SkpdCreate) => http.post<Skpd>('/master/skpd', body),
    updateSkpd: (id: string, body: SkpdUpdate) => http.put<Skpd>(`/master/skpd/${id}`, body),
    impor: (jenis: JenisImpor, baris: BarisImpor[]) =>
      http.post<HasilImpor>(`/master/${{ skpd: 'skpd', lokasi: 'locations', dana: 'funding-sources' }[jenis]}/import`, { baris }),
    createLocation: (body: LocationCreate) => http.post<Location>('/master/locations', body),
    createFundingSource: (body: FundingSourceCreate) => http.post<FundingSource>('/master/funding-sources', body),
  },

  /* ── Kodefikasi Barang ─────────────────────────────────── */
  kodefikasi: {
    list: (query: PageQuery) =>
      toPage<KodefikasiBarang>(http.get('/kodefikasi-barang', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    tree: () => http.get<KodefikasiBarangTree[]>('/kodefikasi-barang/tree'),
    levels: () => http.get<{ level: string; label: string; index: number }[]>('/kodefikasi-barang/levels'),
    get: (id: string) => http.get<KodefikasiBarang>(`/kodefikasi-barang/${id}`),
    create: (body: KodefikasiBarangCreate) => http.post<KodefikasiBarang>('/kodefikasi-barang', body),
    update: (id: string, body: KodefikasiBarangUpdate) => http.put<KodefikasiBarang>(`/kodefikasi-barang/${id}`, body),
    remove: (id: string) => http.delete<void>(`/kodefikasi-barang/${id}`),
    export: () => http.get<{ csv: string; filename: string }>('/kodefikasi-barang/export'),
    import: (csv: string) => http.post<KodefikasiImportResult>('/kodefikasi-barang/import', { csv }),
  },

  /* ── Pengguna ─────────────────────────────────────────── */
  users: {
    list: (query: PageQuery) =>
      toPage<AppUser>(http.get('/users', { query: query as Record<string, string | number | boolean | undefined> }), sizeOf(query)),
    create: (body: UserCreate) => http.post<AppUser>('/users', body),
    update: (id: string, body: UserUpdate) => http.put<AppUser>(`/users/${id}`, body),
    updateStatus: (id: string, aktif: boolean) =>
      http.patch(`/users/${id}/status`, { aktif }),
    remove: (id: string) => http.delete<void>(`/users/${id}`),
    resetPassword: (id: string) => http.post<{ passwordSementara: string }>(`/users/${id}/reset-password`, {}),
  },
}

export type { Page }

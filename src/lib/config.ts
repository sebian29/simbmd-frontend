/**
 * Konfigurasi runtime aplikasi.
 * Semua nilai berasal dari environment variable Vite (prefix VITE_).
 */

const env = import.meta.env as Record<string, string | undefined>

const bool = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined || value === '') return fallback
  return value === 'true' || value === '1'
}

const num = (value: string | undefined, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

const trimSlash = (value: string): string => value.replace(/\/+$/, '')

/** Parse `key:value,key2:value2` menjadi objek header. */
const parseHeaders = (raw: string | undefined): Record<string, string> => {
  if (!raw) return {}
  const out: Record<string, string> = {}
  for (const pair of raw.split(',')) {
    const idx = pair.indexOf(':')
    if (idx <= 0) continue
    const key = pair.slice(0, idx).trim()
    const value = pair.slice(idx + 1).trim()
    if (key) out[key] = value
  }
  return out
}

const baseUrl = trimSlash(env.VITE_API_BASE_URL ?? '')
const prefix = '/' + trimSlash((env.VITE_API_PREFIX ?? '/api/v1').replace(/^\/+/, ''))

/** Nilai dari setup awal. Bila kosong, environment variable yang dipakai. */
export const runtime = {
  instansi: null as string | null,
  tahunAnggaran: null as number | null,
  /** Database dikosongkan pada sesi ini, sehingga akun demo sudah tidak ada. */
  dataDikosongkan: false,
  instansiBawaan: env.VITE_APP_INSTANSI || 'Pemerintah Daerah',
}

export type AuthMode = 'jwt' | 'session'
export type EnvelopeMode = 'auto' | 'data' | 'none'

export const config = {
  appName: env.VITE_APP_NAME || 'SIMBMD',
  appLongName:
    env.VITE_APP_LONG_NAME || 'Sistem Informasi Manajemen Barang Milik Daerah',
  get instansi(): string {
    return runtime.instansi ?? runtime.instansiBawaan
  },
  /** Alamat aplikasi yang ditanam di QR label. Kosong berarti alamat yang sedang dibuka. */
  publicUrl: trimSlash(env.VITE_PUBLIC_URL ?? ''),
  get tahunAnggaran(): number {
    return runtime.tahunAnggaran ?? Number(env.VITE_APP_TAHUN_ANGGARAN || new Date().getFullYear())
  },

  /** Contoh: https://api.simbmd.go.id  |  '' (same-origin / proxy) */
  apiBaseUrl: baseUrl,
  apiPrefix: prefix,
  /** URL absolut endpoint API, mis. `/api/v1/assets` atau `https://api.../api/v1/assets` */
  get apiUrl(): string {
    return `${baseUrl}${prefix}`
  },

  requestTimeout: num(env.VITE_REQUEST_TIMEOUT, 20_000),
  authMode: (env.VITE_AUTH_MODE as AuthMode) || 'jwt',
  withCredentials: bool(env.VITE_WITH_CREDENTIALS, false),
  envelope: (env.VITE_RESPONSE_ENVELOPE as EnvelopeMode) || 'auto',
  extraHeaders: parseHeaders(env.VITE_EXTRA_HEADERS),

  useMock: bool(env.VITE_USE_MOCK, false),
  /** Mock dimulai kosong sehingga wizard setup awal tampil. */
  mockSetup: bool(env.VITE_MOCK_SETUP, false),
  mockDelay: num(env.VITE_MOCK_DELAY, 250),

  defaultPageSize: 10,
  pageSizeOptions: [10, 25, 50, 100],

  /** Endpoint autentikasi (relatif terhadap apiPrefix) */
  auth: {
    login: '/auth/login',
    refresh: '/auth/refresh',
    logout: '/auth/logout',
    me: '/auth/me',
  },

  storageKeys: {
    accessToken: 'simbmd.access_token',
    refreshToken: 'simbmd.refresh_token',
    user: 'simbmd.user',
    theme: 'simbmd.theme',
    sidebar: 'simbmd.sidebar',
    setupDraft: 'simbmd.setup_draft',
  },

  build: {
    mode: env.MODE ?? 'development',
    dev: Boolean(env.DEV),
  },
} as const

export const isDev = config.build.dev

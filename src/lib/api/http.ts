import { config } from '$lib/config'
import { ApiError, toApiError } from './errors'

/* ───────────────────────── Hook autentikasi ───────────────────────── */

export interface AuthHooks {
  getAccessToken: () => string | null
  /** Coba perbarui token. Kembalikan true bila berhasil. */
  refresh: () => Promise<boolean>
  /** Dipanggil saat sesi benar-benar tidak valid. */
  onUnauthorized: (code?: string) => void
}

let hooks: AuthHooks = {
  getAccessToken: () => null,
  refresh: async () => false,
  onUnauthorized: () => {},
}

/** Dipanggil sekali oleh auth store saat aplikasi dimuat (menghindari circular import). */
export function setAuthHooks(partial: Partial<AuthHooks>): void {
  hooks = { ...hooks, ...partial }
}

/* ───────────────────────── Tipe request ───────────────────────── */

export type QueryValue = string | number | boolean | null | undefined
export type QueryParams = Record<string, QueryValue | QueryValue[]>

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface RequestOptions {
  method?: HttpMethod
  body?: unknown
  query?: QueryParams
  headers?: Record<string, string>
  /** Sertakan Bearer token (default true). */
  auth?: boolean
  signal?: AbortSignal
  timeout?: number
  /** Jangan buka envelope { data: ... }. */
  raw?: boolean
  /** Kembalikan isi respons sukses sebagai Blob (unduhan berkas). */
  blob?: boolean
  _retried?: boolean
}

/* ───────────────────────── Helper ───────────────────────── */

export function buildQuery(query?: QueryParams): string {
  if (!query) return ''
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue
    if (Array.isArray(value)) {
      for (const item of value) {
        if (item !== undefined && item !== null && item !== '') sp.append(key, String(item))
      }
    } else {
      sp.append(key, String(value))
    }
  }
  const qs = sp.toString()
  return qs ? `?${qs}` : ''
}

export function resolveUrl(path: string, query?: QueryParams): string {
  if (/^https?:\/\//i.test(path)) return `${path}${buildQuery(query)}`
  const normalized = path.startsWith('/') ? path : `/${path}`
  return `${config.apiUrl}${normalized}${buildQuery(query)}`
}

const readCookie = (name: string): string | null => {
  if (typeof document === 'undefined') return null
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`))
  return match ? decodeURIComponent(match[1]) : null
}

/** Buka pembungkus respons `{ data: ... }` bila dikonfigurasi. */
function unwrapEnvelope(payload: unknown): unknown {
  if (config.envelope === 'none') return payload
  if (config.envelope === 'data') {
    if (payload && typeof payload === 'object' && 'data' in (payload as object)) {
      return (payload as { data: unknown }).data
    }
    return payload
  }
  // auto
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>
    if ('data' in obj) {
      const allowed = new Set(['data', 'message', 'meta', 'success', 'timestamp', 'status', 'errors'])
      if (Object.keys(obj).every((key) => allowed.has(key))) return obj.data
    }
  }
  return payload
}

async function parseBody(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) return null
  const text = await response.text()
  if (!text) return null
  const type = response.headers.get('content-type') ?? ''
  if (type.includes('json') || text.startsWith('{') || text.startsWith('[')) {
    try {
      return JSON.parse(text)
    } catch {
      return text
    }
  }
  return text
}

/* ───────────────────────── Request utama ───────────────────────── */

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET'

  // Mode demo: seluruh request dilayani mock in-memory.
  if (config.useMock) {
    const { mockRequest } = await import('$lib/mock/handlers')
    try {
      return await mockRequest<T>({
        method,
        path,
        query: options.query,
        body: options.body,
        auth: options.auth !== false,
        token: options.auth !== false ? hooks.getAccessToken() : null,
      })
    } catch (err) {
      if ((err as ApiError).status === 401 && options.auth !== false && !options._retried) {
        const refreshed = await hooks.refresh().catch(() => false)
        if (refreshed) return request<T>(path, { ...options, _retried: true })
        hooks.onUnauthorized((err as ApiError).code)
      }
      throw err
    }
  }

  const url = resolveUrl(path, options.query)
  const headers: Record<string, string> = {
    Accept: 'application/json, application/problem+json',
    'X-Request-Id': crypto.randomUUID?.() ?? `req-${Date.now()}`,
    ...config.extraHeaders,
    ...options.headers,
  }

  const token = options.auth !== false ? hooks.getAccessToken() : null
  if (token) headers.Authorization = `Bearer ${token}`

  // Spring Security CSRF (mode session): ambil token dari cookie XSRF-TOKEN.
  if (config.authMode === 'session') {
    const csrf = readCookie('XSRF-TOKEN')
    if (csrf && method !== 'GET') headers['X-XSRF-TOKEN'] = csrf
  }

  let body: BodyInit | undefined
  if (options.body instanceof FormData) {
    body = options.body
  } else if (options.body !== undefined && options.body !== null) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }

  const controller = new AbortController()
  const timeout = options.timeout ?? config.requestTimeout
  const timer = setTimeout(() => controller.abort(new DOMException('Request timeout', 'TimeoutError')), timeout)

  if (options.signal) {
    if (options.signal.aborted) controller.abort(options.signal.reason)
    else options.signal.addEventListener('abort', () => controller.abort(options.signal?.reason), { once: true })
  }

  let response: Response
  try {
    response = await fetch(url, {
      method,
      headers,
      body,
      signal: controller.signal,
      credentials: config.withCredentials ? 'include' : 'same-origin',
      mode: 'cors',
    })
  } catch (err) {
    clearTimeout(timer)
    if ((err as Error)?.name === 'AbortError' || (err as Error)?.name === 'TimeoutError') {
      throw new ApiError({
        status: 0,
        title: 'Waktu permintaan habis',
        detail: `Server tidak merespons dalam ${Math.round(timeout / 1000)} detik.`,
      })
    }
    throw new ApiError({
      status: 0,
      title: 'Koneksi gagal',
      detail: 'Tidak dapat menghubungi server. Pastikan backend berjalan dan URL API benar.',
    })
  } finally {
    clearTimeout(timer)
  }

  // Sesi kedaluwarsa → coba refresh sekali.
  if (response.status === 401 && options.auth !== false && !options._retried) {
    const refreshed = await hooks.refresh().catch(() => false)
    if (refreshed) return request<T>(path, { ...options, _retried: true })
    const alasan = await parseBody(response.clone())
    hooks.onUnauthorized(toApiError(401, alasan).code)
  }

  if (options.blob && response.ok) return (await response.blob()) as T

  const payload = await parseBody(response)

  if (!response.ok) {
    throw toApiError(response.status, payload, response.statusText || 'Permintaan gagal')
  }

  return (options.raw ? payload : unwrapEnvelope(payload)) as T
}

/* ───────────────────────── Shortcut ───────────────────────── */

export const http = {
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'GET' }),

  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'POST', body }),

  put: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'PUT', body }),

  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'PATCH', body }),

  delete: <T = void>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'DELETE' }),

  upload: <T>(path: string, file: File, field = 'file', options?: Omit<RequestOptions, 'method' | 'body'>) => {
    const form = new FormData()
    form.append(field, file)
    return request<T>(path, { ...options, method: 'POST', body: form })
  },
}

export { ApiError, toApiError }

/**
 * Kesalahan API terstandar.
 * Memetakan respons Spring Boot 4 Problem Details (RFC 9457,
 * `application/problem+json`) ke objek yang mudah dipakai UI.
 */
export interface ProblemDetail {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  code?: string
  traceId?: string
  errors?: { field?: string; defaultMessage?: string; message?: string; rejectedValue?: unknown }[]
}

export class ApiError extends Error {
  readonly status: number
  readonly title: string
  readonly detail?: string
  readonly code?: string
  readonly traceId?: string
  readonly fieldErrors: Record<string, string>
  readonly raw?: unknown

  constructor(init: {
    status: number
    title: string
    detail?: string
    code?: string
    traceId?: string
    fieldErrors?: Record<string, string>
    raw?: unknown
  }) {
    super(init.detail || init.title)
    this.name = 'ApiError'
    this.status = init.status
    this.title = init.title
    this.detail = init.detail
    this.code = init.code
    this.traceId = init.traceId
    this.fieldErrors = init.fieldErrors ?? {}
    this.raw = init.raw
  }

  get isNetworkError(): boolean {
    return this.status === 0
  }

  get isUnauthorized(): boolean {
    return this.status === 401
  }

  get isForbidden(): boolean {
    return this.status === 403
  }

  get isValidation(): boolean {
    return this.status === 422 || this.status === 400
  }

  get messageForUser(): string {
    if (this.status === 0) return 'Tidak dapat terhubung ke server. Periksa koneksi atau status backend.'
    if (this.status === 401) return 'Sesi Anda telah berakhir. Silakan masuk kembali.'
    if (this.status === 403) return 'Anda tidak memiliki hak akses untuk tindakan ini.'
    if (this.status === 404) return this.detail || 'Data tidak ditemukan.'
    if (this.status === 409) return this.detail || 'Data bertentangan dengan data lain.'
    if (this.isValidation) return this.detail || 'Data yang dikirim tidak valid.'
    if (this.status >= 500) return 'Terjadi kesalahan pada server. Silakan coba beberapa saat lagi.'
    return this.detail || this.title
  }
}

/** Normalisasi payload problem+json / respons error Spring menjadi ApiError. */
export function toApiError(status: number, payload: unknown, fallbackTitle = 'Permintaan gagal'): ApiError {
  const p = (payload ?? {}) as ProblemDetail & { message?: string; error?: string; fieldErrors?: Record<string, string> }

  const fieldErrors: Record<string, string> = { ...(p.fieldErrors ?? {}) }
  if (Array.isArray(p.errors)) {
    for (const err of p.errors) {
      const key = err.field ?? 'global'
      fieldErrors[key] = err.defaultMessage ?? err.message ?? 'Nilai tidak valid'
    }
  }

  const detail =
    p.detail ??
    p.message ??
    (typeof p === 'string' ? p : undefined) ??
    (Array.isArray(p.errors) ? undefined : p.error)

  return new ApiError({
    status,
    title: p.title ?? p.error ?? fallbackTitle,
    detail,
    code: p.code,
    traceId: p.traceId ?? (p as { trace?: string }).trace,
    fieldErrors,
    raw: payload,
  })
}

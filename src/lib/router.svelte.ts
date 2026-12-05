import { buildQuery, type QueryParams } from '$lib/api/http'

export type RouteParams = Record<string, string>

/** Cocokkan pola rute (`/aset/:id`) dengan path aktual. */
export function matchRoute(pattern: string, path: string): RouteParams | null {
  const p = pattern.split('/').filter(Boolean)
  const s = path.split('/').filter(Boolean)
  if (p.length !== s.length) return null

  const params: RouteParams = {}
  for (let i = 0; i < p.length; i++) {
    const segment = p[i]
    if (segment.startsWith(':')) {
      params[segment.slice(1)] = decodeURIComponent(s[i])
    } else if (segment !== s[i]) {
      return null
    }
  }
  return params
}

const parseHash = (): { path: string; query: Record<string, string> } => {
  if (typeof window === 'undefined') return { path: '/', query: {} }
  const raw = window.location.hash.replace(/^#/, '') || '/'
  const [pathPart, queryPart] = raw.split('?')
  const query: Record<string, string> = {}
  if (queryPart) {
    new URLSearchParams(queryPart).forEach((value, key) => {
      query[key] = value
    })
  }
  return { path: pathPart || '/', query }
}

class RouterStore {
  path = $state('/')
  query = $state<Record<string, string>>({})
  private started = false

  init(): void {
    if (this.started || typeof window === 'undefined') return
    this.started = true
    this.sync()
    window.addEventListener('hashchange', () => this.sync())
  }

  private sync(): void {
    const previous = this.path
    const { path, query } = parseHash()
    this.path = path
    this.query = query
    if (previous !== path) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    }
  }

  navigate(
    to: string,
    options: {
      replace?: boolean
      query?: Record<string, string | number | boolean | null | undefined>
    } = {},
  ): void {
    const path = to.startsWith('/') ? to : `/${to}`
    const qs = options.query ? buildQuery(options.query as QueryParams) : ''
    const hash = `#${path}${qs}`
    if (options.replace) {
      history.replaceState(null, '', hash)
      this.sync()
    } else if (window.location.hash === hash) {
      this.sync()
    } else {
      window.location.hash = hash
    }
  }

  /** Ubah query string tanpa menambah riwayat (untuk filter tabel). */
  setQuery(patch: Record<string, string | number | boolean | null | undefined>): void {
    const next: Record<string, string | number | boolean | null | undefined> = { ...this.query }
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined || value === null || value === '') delete next[key]
      else next[key] = value
    }
    this.navigate(this.path, { query: next, replace: true })
  }

  link(path: string): string {
    return `#${path}`
  }

  /** Tautan detail aset. */
  asset(id: string): string {
    return `#/aset/${id}`
  }
}

export const router = new RouterStore()

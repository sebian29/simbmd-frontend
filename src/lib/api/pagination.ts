import type { Page, PageMeta } from '$lib/types'
import { emptyPage } from '$lib/types'

interface SpringPageLike {
  content?: unknown
  items?: unknown
  data?: unknown
  records?: unknown
  totalElements?: number
  totalPages?: number
  number?: number
  size?: number
  page?: { number?: number; size?: number; totalElements?: number; totalPages?: number }
  meta?: { page?: number; size?: number; total?: number; totalPages?: number }
  _embedded?: Record<string, unknown>
}

const toInt = (value: unknown, fallback: number): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}

/**
 * Menormalkan berbagai bentuk respons paginasi menjadi `Page<T>`:
 *  - Spring Data `Page` klasik  : { content, totalElements, totalPages, number, size }
 *  - Spring Data `PagedModel`   : { content, page: { number, size, totalElements, totalPages } }
 *  - HAL                        : { _embedded: { ... }, page: {...} }
 *  - Kustom                     : { items, total, page, size }
 */
export function normalizePage<T>(raw: unknown, fallbackSize = 10): Page<T> {
  if (!raw) return emptyPage<T>(fallbackSize)

  if (Array.isArray(raw)) {
    const content = raw as T[]
    return {
      content,
      page: {
        page: 0,
        size: content.length,
        totalElements: content.length,
        totalPages: content.length ? 1 : 0,
      },
    }
  }

  if (typeof raw !== 'object') return emptyPage<T>(fallbackSize)
  const obj = raw as SpringPageLike

  let content: T[] = []
  if (Array.isArray(obj.content)) content = obj.content as T[]
  else if (Array.isArray(obj.items)) content = obj.items as T[]
  else if (Array.isArray(obj.records)) content = obj.records as T[]
  else if (Array.isArray(obj.data)) content = obj.data as T[]
  else if (obj._embedded) {
    const firstArray = Object.values(obj._embedded).find((v) => Array.isArray(v))
    if (Array.isArray(firstArray)) content = firstArray as T[]
  }

  const meta: PageMeta = {
    page: toInt(obj.page?.number ?? obj.meta?.page ?? obj.number, 0),
    size: toInt(obj.page?.size ?? obj.meta?.size ?? obj.size, fallbackSize),
    totalElements: toInt(
      obj.page?.totalElements ?? obj.meta?.total ?? obj.totalElements,
      content.length,
    ),
    totalPages: toInt(obj.page?.totalPages ?? obj.meta?.totalPages ?? obj.totalPages, 0),
  }
  if (!meta.totalPages && meta.totalElements > 0) {
    meta.totalPages = Math.max(1, Math.ceil(meta.totalElements / Math.max(1, meta.size)))
  }

  return { content, page: meta }
}

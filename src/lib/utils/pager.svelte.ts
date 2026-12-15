import type { Page, PageQuery } from '$lib/types'

export type PageFetcher<T> = (query: PageQuery) => Promise<Page<T>>
export type Filters = Record<string, string | number | boolean | undefined>

/**
 * State paginasi + pemuatan data untuk halaman daftar.
 * Dipakai di dalam komponen dengan `$effect(() => pager.load({ ...filters }))`.
 */
export function createPager<T>(fetcher: PageFetcher<T>, options: { size?: number; sort?: string } = {}) {
  let items = $state<T[]>([])
  let total = $state(0)
  let page = $state(0)
  let size = $state(options.size ?? 10)
  let sort = $state(options.sort ?? '')
  let loading = $state(false)
  let error = $state('')
  let requestId = 0

  async function load(filters: Filters = {}): Promise<void> {
    const id = ++requestId
    loading = true
    error = ''
    try {
      const result = await fetcher({ ...filters, page, size, sort: sort || undefined })
      if (id !== requestId) return
      items = result.content
      total = result.page.totalElements
    } catch (err) {
      if (id !== requestId) return
      items = []
      total = 0
      error = (err as { messageForUser?: string; message?: string }).messageForUser
        ?? (err as Error).message
        ?? 'Gagal memuat data.'
    } finally {
      if (id === requestId) loading = false
    }
  }

  return {
    get items() { return items },
    get total() { return total },
    get page() { return page },
    get size() { return size },
    get sort() { return sort },
    get loading() { return loading },
    get error() { return error },

    setPage(next: number) {
      page = Math.max(0, next)
    },
    setSize(next: number) {
      size = next
      page = 0
    },
    setSort(next: string) {
      sort = next
      page = 0
    },
    toggleSort(key: string) {
      const [field, dir] = sort.split(',')
      sort = field === key && dir === 'asc' ? `${key},desc` : `${key},asc`
      page = 0
    },
    reset() {
      page = 0
    },
    load,
  }
}

export type Pager<T> = ReturnType<typeof createPager<T>>

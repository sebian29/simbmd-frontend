<script lang="ts">
  import Icon from './Icon.svelte'
  import { formatNumber } from '$lib/utils/format'

  let {
    page = 0,
    size = 10,
    total = 0,
    onchange,
    onsize,
    sizeOptions = [10, 25, 50, 100],
  }: {
    page: number
    size: number
    total: number
    onchange: (page: number) => void
    onsize?: (size: number) => void
    sizeOptions?: number[]
  } = $props()

  const totalPages = $derived(Math.max(1, Math.ceil(total / Math.max(1, size))))
  const from = $derived(total === 0 ? 0 : page * size + 1)
  const to = $derived(Math.min(total, (page + 1) * size))

  type PageToken = number | 'gap-start' | 'gap-end'

  const tokens = $derived.by<PageToken[]>(() => {
    const last = totalPages - 1
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i)

    const out: PageToken[] = [0]
    const start = Math.max(1, page - 1)
    const end = Math.min(last - 1, page + 1)

    if (start > 1) out.push('gap-start')
    for (let i = start; i <= end; i++) out.push(i)
    if (end < last - 1) out.push('gap-end')
    out.push(last)
    return out
  })
</script>

<div class="pagination">
  <div class="row gap-12">
    <span>Menampilkan <strong>{formatNumber(from)}–{formatNumber(to)}</strong> dari <strong>{formatNumber(total)}</strong> data</span>
    {#if onsize}
      <label class="row gap-4 text-sm">
        <span class="hide-sm">Baris</span>
        <select
          class="select"
          aria-label="Baris per halaman"
          style="height:30px;width:70px;font-size:12px"
          value={size}
          onchange={(e) => onsize(Number(e.currentTarget.value))}
        >
          {#each sizeOptions as opt}
            <option value={opt}>{opt}</option>
          {/each}
        </select>
      </label>
    {/if}
  </div>

  <div class="pagination__pages">
    <button class="page-btn" disabled={page <= 0} onclick={() => onchange(page - 1)} aria-label="Halaman sebelumnya">
      <Icon name="chevronLeft" size={15} />
    </button>
    {#each tokens as token, i (i)}
      {#if typeof token === 'number'}
        <button
          class="page-btn"
          class:is-active={token === page}
          onclick={() => onchange(token)}
          aria-current={token === page ? 'page' : undefined}
        >
          {token + 1}
        </button>
      {:else}
        <span class="page-btn" style="cursor:default">…</span>
      {/if}
    {/each}
    <button class="page-btn" disabled={page >= totalPages - 1} onclick={() => onchange(page + 1)} aria-label="Halaman berikutnya">
      <Icon name="chevronRight" size={15} />
    </button>
  </div>
</div>

<script lang="ts" generics="T">
  import type { Snippet } from 'svelte'
  import Icon from './Icon.svelte'
  import type { Column } from './table'

  interface Props {
    columns: Column[]
    rows: T[]
    row: Snippet<[T]>
    rowKey?: (row: T) => string
    loading?: boolean
    compact?: boolean
    skeletonRows?: number
    emptyTitle?: string
    emptyDescription?: string
    sort?: string
    onsort?: (key: string) => void
  }

  let {
    columns,
    rows,
    row,
    rowKey,
    loading = false,
    compact = false,
    skeletonRows = 6,
    emptyTitle = 'Belum ada data',
    emptyDescription = 'Data akan muncul di sini setelah tersedia.',
    sort = '',
    onsort,
  }: Props = $props()

  const sortField = $derived(sort.split(',')[0] ?? '')
  const sortDir = $derived(sort.split(',')[1] ?? 'asc')
</script>

<div class="table-wrap">
  <table class="table" class:table--compact={compact}>
    <thead>
      <tr>
        {#each columns as col (col.key)}
          {@const dapatDiurut = Boolean(col.sortable && onsort)}
          <th
            scope="col"
            style="{col.width ? `width:${col.width};` : ''}text-align:{col.align ?? 'left'}"
            class:sortable={dapatDiurut}
            class:hide-sm={col.hideSm}
            aria-sort={dapatDiurut && sortField === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
          >
            {#if dapatDiurut}
              <button type="button" class="th-urut" onclick={() => onsort?.(col.key)}>
                {col.label}
                {#if sortField === col.key}
                  <span class="sort-ind">
                    <Icon name="chevronDown" size={12} stroke={2.4} class={sortDir === 'asc' ? 'rot-180' : ''} />
                  </span>
                {/if}
              </button>
            {:else}
              {col.label}
            {/if}
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#if loading}
        {#each Array(skeletonRows) as _, i (i)}
          <tr>
            {#each columns as col, j (col.key)}
              <td>
                <div class="skeleton" style="height:13px;width:{j === 0 ? 70 : 40 + ((i * 7 + j * 11) % 45)}%"></div>
              </td>
            {/each}
          </tr>
        {/each}
      {:else if rows.length === 0}
        <tr>
          <td colspan={columns.length}>
            <div class="empty">
              <div class="empty__icon"><Icon name="search" size={20} /></div>
              <div class="empty__title">{emptyTitle}</div>
              <div class="empty__desc">{emptyDescription}</div>
            </div>
          </td>
        </tr>
      {:else}
        {#each rows as item, i (rowKey ? rowKey(item) : i)}
          {@render row(item)}
        {/each}
      {/if}
    </tbody>
  </table>
</div>

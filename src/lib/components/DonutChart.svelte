<script lang="ts">
  import { formatNumber } from '$lib/utils/format'

  let {
    data,
    size = 176,
    thickness = 5.5,
    centerLabel = 'Total',
    centerValue = '',
  }: {
    data: { label: string; value: number; color?: string }[]
    size?: number
    thickness?: number
    centerLabel?: string
    centerValue?: string
  } = $props()

  const PALETTE = ['#2563eb', '#0ea5e9', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444']

  const total = $derived(data.reduce((sum, item) => sum + item.value, 0))

  const segments = $derived.by(() => {
    const t = total || 1
    let acc = 0
    return data.map((item, i) => {
      const pct = (item.value / t) * 100
      const seg = {
        ...item,
        pct,
        offset: acc,
        color: item.color ?? PALETTE[i % PALETTE.length],
      }
      acc += pct
      return seg
    })
  })
</script>

<div style="position:relative;width:{size}px;height:{size}px;flex:none">
  <svg viewBox="0 0 42 42" width={size} height={size} role="img" aria-label="Distribusi data">
    <circle cx="21" cy="21" r="15.9155" fill="none" stroke="var(--surface-3)" stroke-width={thickness} />
    {#each segments as seg (seg.label)}
      <circle
        cx="21"
        cy="21"
        r="15.9155"
        fill="none"
        stroke={seg.color}
        stroke-width={thickness}
        pathLength="100"
        stroke-dasharray="{seg.pct} {100 - seg.pct}"
        stroke-dashoffset={-seg.offset}
        transform="rotate(-90 21 21)"
      >
        <title>{seg.label}: {formatNumber(seg.value)} ({seg.pct.toFixed(1)}%)</title>
      </circle>
    {/each}
  </svg>
  <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none">
    <div style="font-size:10.5px;color:var(--muted);text-transform:uppercase;letter-spacing:.06em;font-weight:600">
      {centerLabel}
    </div>
    <div style="font-size:20px;font-weight:700;letter-spacing:-.03em;margin-top:2px">
      {centerValue || formatNumber(total)}
    </div>
  </div>
</div>

<script lang="ts">
  import type { IconName } from './icons'
  import Icon from './Icon.svelte'

  let {
    label,
    value,
    icon = 'box',
    tone = 'brand',
    meta = '',
    trend,
    trendLabel = '',
    href,
  }: {
    label: string
    value: string
    icon?: IconName
    tone?: 'brand' | 'success' | 'warning' | 'danger' | 'purple' | 'info'
    meta?: string
    trend?: number
    trendLabel?: string
    href?: string
  } = $props()

  const toneClass = $derived(tone === 'brand' ? '' : `stat__icon--${tone}`)
</script>

<svelte:element this={href ? 'a' : 'div'} href={href} class="stat" style={href ? 'text-decoration:none;color:inherit;display:block' : ''}>
  <div class="stat__top">
    <div>
      <div class="stat__label">{label}</div>
      <div class="stat__value">{value}</div>
    </div>
    <div class="stat__icon {toneClass}">
      <Icon name={icon} />
    </div>
  </div>
  <div class="stat__meta">
    {#if trend !== undefined}
      <span class="trend" class:trend--up={trend >= 0} class:trend--down={trend < 0}>
        <Icon name="trendUp" size={13} stroke={2.2} />
        {trend >= 0 ? '+' : ''}{trend}%
      </span>
    {/if}
    {#if trendLabel}<span>{trendLabel}</span>{/if}
    {#if meta}<span>{meta}</span>{/if}
  </div>
</svelte:element>

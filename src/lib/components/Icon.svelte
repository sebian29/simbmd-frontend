<script lang="ts">
  import { ICONS, type IconName } from './icons'

  let {
    name,
    size = 18,
    stroke = 1.8,
    class: className = '',
  }: { name: IconName; size?: number; stroke?: number; class?: string } = $props()
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width={stroke}
  stroke-linecap="round"
  stroke-linejoin="round"
  class={className}
  aria-hidden="true"
  focusable="false"
>
  {@html ICONS[name] ?? ''}
</svg>

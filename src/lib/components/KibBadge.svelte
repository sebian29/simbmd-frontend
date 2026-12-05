<script lang="ts">
  import { KIB_REF, type KibCode } from '$lib/types'

  let {
    kib,
    showLabel = false,
  }: { kib: KibCode; showLabel?: boolean } = $props()

  const ref = $derived(KIB_REF[kib])
</script>

<span class="badge badge--brand" title="{ref.singkat}: {ref.nama}" style="font-weight:700">
  {kib}
</span>
{#if showLabel}
  <span class="text-sm text-muted" style="margin-left:4px">{ref.nama}</span>
{/if}

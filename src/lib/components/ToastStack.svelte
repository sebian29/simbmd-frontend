<script lang="ts">
  import { toast } from '$lib/stores/toast.svelte'
  import Icon from './Icon.svelte'
  import type { IconName } from './icons'

  const iconFor: Record<string, IconName> = {
    success: 'checkCircle',
    error: 'xCircle',
    warning: 'alert',
    info: 'info',
  }
</script>

<div class="toast-stack" aria-live="polite" aria-atomic="false">
  {#each toast.items as item (item.id)}
    <div class="toast toast--{item.kind}" role="status">
      <div class="toast__icon">
        <Icon name={iconFor[item.kind] ?? 'info'} size={17} stroke={2} />
      </div>
      <div class="grow">
        <div class="toast__title">{item.title ?? 'Informasi'}</div>
        <div class="toast__msg">{item.message}</div>
      </div>
      <button class="toast__close" onclick={() => toast.dismiss(item.id)} aria-label="Tutup notifikasi">
        <Icon name="x" size={14} />
      </button>
    </div>
  {/each}
</div>

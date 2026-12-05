<script lang="ts">
  import type { WorkflowHistoryEntry } from '$lib/types'
  import { ROLE_LABEL, WORKFLOW_STATUS_LABEL } from '$lib/types'
  import { formatDateTime } from '$lib/utils/format'
  import Icon from './Icon.svelte'

  let { history }: { history: WorkflowHistoryEntry[] } = $props()

  const AKSI_LABEL: Record<WorkflowHistoryEntry['aksi'], string> = {
    BUAT: 'Dokumen dibuat',
    AJUKAN: 'Diajukan',
    VERIFIKASI: 'Diverifikasi',
    SETUJUI: 'Disetujui',
    TOLAK: 'Ditolak',
    SELESAIKAN: 'Diselesaikan',
  }
</script>

{#if history.length}
  <div class="timeline">
    {#each history as entry (entry.id)}
      <div class="timeline__item">
        <span
          class="timeline__dot"
          class:timeline__dot--danger={entry.aksi === 'TOLAK'}
          class:timeline__dot--success={entry.aksi === 'SETUJUI' || entry.aksi === 'SELESAIKAN'}
        ></span>
        <div class="timeline__title">
          {AKSI_LABEL[entry.aksi]}
          {#if entry.ke !== 'DRAFT'}
            <span class="badge badge--neutral badge--sm" style="margin-left:6px">{WORKFLOW_STATUS_LABEL[entry.ke]}</span>
          {/if}
        </div>
        <div class="timeline__meta">
          {formatDateTime(entry.at)} · {entry.oleh} · {ROLE_LABEL[entry.role]}
        </div>
        {#if entry.catatan}
          <div class="timeline__desc">{entry.catatan}</div>
        {/if}
      </div>
    {/each}
  </div>
{:else}
  <div class="empty" style="padding:28px 16px">
    <div class="empty__icon"><Icon name="clock" size={20} /></div>
    <div class="empty__title">Belum ada riwayat</div>
    <div class="empty__desc">Riwayat akan tercatat setelah dokumen diajukan.</div>
  </div>
{/if}

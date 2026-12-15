<script lang="ts">
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { WorkflowAction, WorkflowModule, WorkflowStatus } from '$lib/types'
  import {
    WORKFLOW_ACTIONS,
    allowedActions,
    transitionNoteRequired,
  } from '$lib/workflow'
  import Icon from './Icon.svelte'
  import Modal from './Modal.svelte'
  import BeritaAcara from './BeritaAcara.svelte'

  let {
    module,
    id,
    nomor,
    status,
    skpdNama,
    size = 'sm',
    onupdated,
  }: {
    module: WorkflowModule
    id: string
    nomor: string
    status: WorkflowStatus
    skpdNama?: string
    size?: 'sm' | 'md'
    onupdated?: () => void | Promise<void>
  } = $props()

  let pending = $state<WorkflowAction | null>(null)
  let catatan = $state('')
  let busy = $state(false)
  let error = $state('')
  let dokumenLengkap = $state(true)
  const perluDokumen = $derived(module === 'PENGHAPUSAN' && pending === 'SELESAIKAN')

  const actions = $derived(
    allowedActions(auth.user?.role, {
      module,
      status,
      recordSkpd: skpdNama,
      userSkpd: auth.user?.skpdNama,
    }),
  )

  const meta = $derived(pending ? WORKFLOW_ACTIONS[pending] : null)
  const noteRequired = $derived(pending ? transitionNoteRequired(pending) : false)

  const open = (action: WorkflowAction) => {
    pending = action
    catatan = ''
    error = ''
    // Penghapusan menunggu panel berita acara memastikan kelengkapannya.
    dokumenLengkap = !(module === 'PENGHAPUSAN' && action === 'SELESAIKAN')
  }

  const close = () => {
    if (busy) return
    pending = null
    error = ''
  }

  const confirm = async () => {
    if (!pending) return
    if (transitionNoteRequired(pending) && !catatan.trim()) {
      error = 'Alasan penolakan wajib diisi agar jejak audit jelas.'
      return
    }
    busy = true
    error = ''
    try {
      await api.workflow.transition(module, id, pending, catatan.trim() || undefined)
      toast.success(`Dokumen ${nomor} berhasil di${WORKFLOW_ACTIONS[pending].label.toLowerCase()}.`, 'Alur kerja diperbarui')
      pending = null
      await onupdated?.()
    } catch (err) {
      error = (err as { messageForUser?: string }).messageForUser
        ?? (err as Error).message
        ?? 'Gagal memproses aksi alur kerja.'
    } finally {
      busy = false
    }
  }
</script>

{#if actions.length}
  <div class="cell-actions" onclick={(event) => event.stopPropagation()} onkeydown={(event) => event.stopPropagation()} role="presentation">
    {#each actions as action (action)}
      {@const item = WORKFLOW_ACTIONS[action]}
      <button
        class="btn btn--{item.tone} btn--{size === 'sm' ? 'sm' : 'md'}"
        onclick={() => open(action)}
        title={item.description}
        type="button"
      >
        <Icon name={item.icon} size={14} /> {item.label}
      </button>
    {/each}
  </div>
{/if}

<Modal
  open={pending !== null}
  title={meta?.confirmTitle ?? 'Konfirmasi alur kerja'}
  subtitle={meta?.description}
  onclose={close}
>
  {#if meta}
    <div class="kv">
      <div class="kv__item">
        <div class="kv__label">Dokumen</div>
        <div class="kv__value mono">{nomor}</div>
      </div>
      <div class="kv__item">
        <div class="kv__label">Aksi</div>
        <div class="kv__value">{meta.label}</div>
      </div>
    </div>

    {#if perluDokumen}
      <BeritaAcara {id} onlengkap={(lengkap) => (dokumenLengkap = lengkap)} />
    {/if}

    <div class="field mt-16">
      <label class="field__label" for="wf-catatan">Catatan</label>
      {#if noteRequired}
        <span class="text-muted" style="color:var(--danger)">* wajib diisi agar jejak audit jelas</span>
      {:else}
        <span class="text-muted">(opsional)</span>
      {/if}
      <textarea
        id="wf-catatan"
        class="input"
        rows="3"
        bind:value={catatan}
        placeholder={pending === 'TOLAK' ? 'Tuliskan alasan penolakan…' : 'Catatan tambahan untuk jejak audit…'}
      ></textarea>
    </div>

    {#if error}
      <div class="note note--danger mt-16">
        <Icon name="alert" size={16} />
        <span>{error}</span>
      </div>
    {/if}

    <div class="note mt-16">
      <Icon name="shield" size={16} />
      <span>Aksi dicatat atas nama <strong>{auth.user?.nama}</strong> ({auth.user?.role}) beserta waktu pelaksanaannya.</span>
    </div>
  {/if}

  {#snippet footer()}
    <button class="btn" onclick={close} disabled={busy}>Batal</button>
    <button class="btn btn--{meta?.tone ?? 'primary'}" onclick={confirm} disabled={busy || !dokumenLengkap}>
      <Icon name={meta?.icon ?? 'check'} size={15} />
      {busy ? 'Memproses…' : (meta?.label ?? 'Lanjutkan')}
    </button>
  {/snippet}
</Modal>

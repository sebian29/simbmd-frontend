<script lang="ts">
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import type { WorkflowItem, WorkflowModule } from '$lib/types'
  import { ROLE_LABEL } from '$lib/types'
  import { formatDate, formatRupiah } from '$lib/utils/format'
  import {
    WORKFLOW_ACTIONS,
    WORKFLOW_MODULES,
    allowedActions,
    workflowStatusLabel,
  } from '$lib/workflow'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'
  import BeritaAcara from '$lib/components/BeritaAcara.svelte'
  import WorkflowStepper from '$lib/components/WorkflowStepper.svelte'
  import WorkflowTimeline from '$lib/components/WorkflowTimeline.svelte'

  let { module, id }: { module: string; id: string } = $props()

  let item = $state<WorkflowItem | null>(null)
  let loading = $state(true)
  let error = $state('')
  let loadedKey = ''

  const moduleKey = $derived(
    Object.prototype.hasOwnProperty.call(WORKFLOW_MODULES, module) ? (module as WorkflowModule) : null,
  )
  const meta = $derived(moduleKey ? WORKFLOW_MODULES[moduleKey] : null)

  const actions = $derived(
    item && moduleKey
      ? allowedActions(auth.user?.role, {
          module: moduleKey,
          status: item.status,
          recordSkpd: item.skpdNama,
          userSkpd: auth.user?.skpdNama,
        })
      : [],
  )

  const load = async () => {
    if (!moduleKey) {
      error = 'Modul alur kerja tidak dikenal.'
      loading = false
      return
    }
    loading = true
    error = ''
    try {
      item = await api.workflow.get(moduleKey, id)
    } catch (err) {
      item = null
      error = (err as { messageForUser?: string }).messageForUser
        ?? (err as Error).message
        ?? 'Gagal memuat detail alur kerja.'
    } finally {
      loading = false
    }
  }

  $effect(() => {
    const key = `${module}:${id}`
    if (key === loadedKey) return
    loadedKey = key
    void load()
  })
</script>

{#if loading}
  <div class="card card__body" style="padding:24px">
    <div class="skeleton" style="height:14px;width:35%"></div>
    <div class="skeleton mt-16" style="height:26px;width:60%"></div>
    <div class="skeleton mt-16" style="height:180px"></div>
  </div>
{:else if error || !item}
  <PageHeader
    title="Detail Alur Kerja"
    subtitle="Dokumen tidak dapat ditampilkan"
    icon="alert"
    breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Alur Kerja', href: '#/alur-kerja' }, { label: 'Detail' }]}
  />
  <div class="note note--danger">
    <Icon name="alert" />
    <div class="grow">{error || 'Dokumen tidak ditemukan.'}</div>
    <a class="btn btn--sm" href="#/alur-kerja">Kembali ke inbox</a>
  </div>
{:else if meta}
  <PageHeader
    title={item.judul}
    subtitle={`${item.nomor} · ${meta.longLabel}`}
    icon={meta.icon}
    breadcrumbs={[
      { label: 'Beranda', href: '#/' },
      { label: 'Alur Kerja', href: '#/alur-kerja' },
      { label: meta.label, href: `#${meta.path}` },
      { label: 'Detail' },
    ]}
  >
    <StatusBadge status={item.status} />
    <a class="btn btn--ghost btn--sm" href="#/alur-kerja">
      <Icon name="arrowLeft" size={14} /> Kembali
    </a>
    <WorkflowActionBar
      module={item.module}
      id={item.id}
      nomor={item.nomor}
      status={item.status}
      skpdNama={item.skpdNama}
      size="md"
      onupdated={load}
    />
  </PageHeader>

  <div class="card card__body mb-16">
    <WorkflowStepper status={item.status} />
  </div>

  {#if item.module === 'PENGHAPUSAN'}
    <BeritaAcara id={item.id} bingkai />
  {/if}

  {#if item.catatanWorkflow && item.status === 'DITOLAK'}
    <div class="note note--danger mb-16">
      <Icon name="xCircle" size={16} />
      <div class="grow">
        <div class="strong">Dokumen ditolak</div>
        <div class="text-sm" style="margin-top:2px">{item.catatanWorkflow}</div>
      </div>
    </div>
  {/if}

  <div class="workflow-detail-grid">
    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Ringkasan Dokumen</div>
          <div class="card__sub">Data utama dan posisi dokumen saat ini</div>
        </div>
        <span class="badge badge--outline badge--sm">{meta.label}</span>
      </div>
      <div class="card__body">
        <div class="kv">
          <div class="kv__item">
            <div class="kv__label">Nomor Dokumen</div>
            <div class="kv__value mono">{item.nomor}</div>
          </div>
          <div class="kv__item">
            <div class="kv__label">Status Alur Kerja</div>
            <div class="kv__value"><StatusBadge status={item.status} size="sm" /></div>
          </div>
          {#each item.detail as row (row.label)}
            <div class="kv__item">
              <div class="kv__label">{row.label}</div>
              <div class="kv__value">{row.value}</div>
            </div>
          {/each}
          {#if item.nilai !== undefined}
            <div class="kv__item">
              <div class="kv__label">Nilai</div>
              <div class="kv__value strong">{formatRupiah(item.nilai)}</div>
            </div>
          {/if}
          <div class="kv__item">
            <div class="kv__label">Diajukan Oleh</div>
            <div class="kv__value">{item.diajukanOleh ?? '-'}</div>
          </div>
          <div class="kv__item">
            <div class="kv__label">Tanggal Diajukan</div>
            <div class="kv__value">{item.diajukanPada ? formatDate(item.diajukanPada) : '-'}</div>
          </div>
        </div>
      </div>
      <div class="card__foot text-sm text-muted">
        <Icon name="shield" size={14} /> Tahap saat ini: <strong>{workflowStatusLabel(item.status)}</strong>.
        Hak tindakan mengikuti peran {ROLE_LABEL[auth.user?.role ?? 'VIEWER']}.
      </div>
    </div>

    <div class="card">
      <div class="card__head">
        <div>
          <div class="card__title">Kewenangan Berikutnya</div>
          <div class="card__sub">Aksi yang tersedia untuk peran Anda</div>
        </div>
      </div>
      <div class="card__body">
        {#if actions.length}
          <div class="workflow-next-list">
            {#each actions as action (action)}
              {@const actionMeta = WORKFLOW_ACTIONS[action]}
              <div class="workflow-next">
                <span class="workflow-next__icon"><Icon name={actionMeta.icon} size={16} /></span>
                <div class="grow">
                  <div class="strong" style="font-size:13px">{actionMeta.label}</div>
                  <div class="text-xs text-muted">{actionMeta.description}</div>
                </div>
              </div>
            {/each}
          </div>
          <div class="note mt-16">
            <Icon name="info" size={16} />
            <span>Gunakan tombol aksi di bagian atas halaman. Setiap tindakan dicatat pada riwayat alur kerja.</span>
          </div>
        {:else}
          <div class="empty" style="padding:24px 16px">
            <div class="empty__icon"><Icon name="lock" size={20} /></div>
            <div class="empty__title">Tidak ada tindakan untuk peran Anda</div>
            <div class="empty__desc">
              {#if item.status === 'SELESAI'}
                Dokumen sudah selesai dan diarsipkan.
              {:else if item.status === 'DITOLAK'}
                Dokumen ditolak. Pengaju perlu membuat usulan baru atau memperbaiki dokumen.
              {:else}
                Dokumen menunggu peran lain menindaklanjuti tahap ini.
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </div>

  <div class="card mt-16">
    <div class="card__head">
      <div>
        <div class="card__title">Riwayat Alur Kerja</div>
        <div class="card__sub">{item.history.length} catatan jejak audit</div>
      </div>
    </div>
    <div class="card__body">
      <WorkflowTimeline history={item.history} />
    </div>
  </div>
{/if}

<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { createPager } from '$lib/utils/pager.svelte'
  import type { WorkflowItem, WorkflowModule, WorkflowStatus, WorkflowSummary } from '$lib/types'
  import { ROLE_LABEL } from '$lib/types'
  import { formatDate, formatRupiah, formatRupiahCompact, formatNumber } from '$lib/utils/format'
  import { WORKFLOW_MODULES, WORKFLOW_MODULE_ORDER } from '$lib/workflow'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import StatCard from '$lib/components/StatCard.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'

  type TabKey = 'tugas' | 'verifikasi' | 'persetujuan' | 'disetujui' | 'selesai' | 'ditolak' | 'semua'

  interface TabDef {
    key: TabKey
    label: string
    status: WorkflowStatus | ''
    scope: 'mine' | 'all'
  }

  const TABS: TabDef[] = [
    { key: 'tugas', label: 'Tugas Saya', status: '', scope: 'mine' },
    { key: 'verifikasi', label: 'Menunggu Verifikasi', status: 'DIAJUKAN', scope: 'all' },
    { key: 'persetujuan', label: 'Menunggu Persetujuan', status: 'DIVERIFIKASI', scope: 'all' },
    { key: 'disetujui', label: 'Disetujui', status: 'DISETUJUI', scope: 'all' },
    { key: 'selesai', label: 'Selesai', status: 'SELESAI', scope: 'all' },
    { key: 'ditolak', label: 'Ditolak', status: 'DITOLAK', scope: 'all' },
    { key: 'semua', label: 'Semua Dokumen', status: '', scope: 'all' },
  ]

  const pager = createPager<WorkflowItem>((query) => api.workflow.list(query), {
    sort: 'diajukanPada,desc',
    size: 10,
  })

  let tab = $state<TabKey>('tugas')
  let q = $state('')
  let qDebounced = $state('')
  let moduleFilter = $state<WorkflowModule | ''>('')
  let summary = $state<WorkflowSummary | null>(null)
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const activeTab = $derived(TABS.find((item) => item.key === tab) ?? TABS[0])

  const columns: Column[] = [
    { key: 'nomor', label: 'Dokumen', sortable: true },
    { key: 'skpdNama', label: 'Unit / SKPD' },
    { key: 'nilai', label: 'Nilai', align: 'right', sortable: true },
    { key: 'diajukanPada', label: 'Diajukan', sortable: true },
    { key: 'status', label: 'Status' },
    { key: 'aksi', label: '', align: 'right', width: '190px' },
  ]

  const roleHint = $derived.by(() => {
    const role = auth.user?.role
    if (role === 'SUPER_ADMIN' || role === 'ADMIN_BMD') {
      return 'Anda dapat memverifikasi, menyetujui, menolak, dan menyelesaikan dokumen dari seluruh SKPD.'
    }
    if (role === 'KEPALA_SKPD') {
      return 'Anda dapat menyetujui atau menolak dokumen milik SKPD Anda setelah diverifikasi Pengelola Barang.'
    }
    if (role === 'PENGURUS_BARANG' || role === 'PENYIMPAN_BARANG') {
      return 'Anda dapat mengajukan draft dan menyelesaikan dokumen milik SKPD Anda yang telah disetujui.'
    }
    return 'Anda memiliki akses baca untuk memantau posisi dokumen pada alur kerja.'
  })

  const tabCount = (key: TabKey): number => {
    if (!summary) return 0
    switch (key) {
      case 'tugas':
        return summary.tugasSaya
      case 'verifikasi':
        return summary.perStatus.DIAJUKAN
      case 'persetujuan':
        return summary.perStatus.DIVERIFIKASI
      case 'disetujui':
        return summary.perStatus.DISETUJUI
      case 'selesai':
        return summary.perStatus.SELESAI
      case 'ditolak':
        return summary.perStatus.DITOLAK
      case 'semua':
        return summary.total
    }
  }

  $effect(() => {
    void pager.load({
      q: qDebounced,
      module: moduleFilter || undefined,
      status: activeTab.status || undefined,
      scope: activeTab.scope,
    })
  })

  const loadSummary = async () => {
    try {
      summary = await api.workflow.summary()
    } catch {
      summary = null
    }
  }

  onMount(loadSummary)

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const openDetail = (item: WorkflowItem) => {
    window.location.hash = `#/alur-kerja/${item.module}/${item.id}`
  }

  const refresh = async () => {
    await Promise.all([pager.load({
      q: qDebounced,
      module: moduleFilter || undefined,
      status: activeTab.status || undefined,
      scope: activeTab.scope,
    }), loadSummary()])
  }

  const resetFilters = () => {
    q = ''
    qDebounced = ''
    moduleFilter = ''
    tab = 'tugas'
  }
</script>

<PageHeader
  title="Alur Kerja BMD"
  subtitle="Inbox verifikasi dan persetujuan dokumen pengelolaan BMD dari draft hingga selesai"
  icon="activity"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Alur Kerja' }]}
>
  <span class="badge badge--brand">{formatNumber(summary?.tugasSaya ?? 0)} tugas saya</span>
  <button class="btn btn--ghost btn--sm" onclick={refresh}>
    <Icon name="refresh" size={14} /> Muat ulang
  </button>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>{roleHint} Alur mengikuti Permendagri 47/2021: usulan diajukan, diverifikasi Pengelola Barang, disetujui sesuai kewenangan, lalu ditutup setelah pelaksanaan selesai.</span>
</div>

<div class="stat-grid mb-16">
  <StatCard label="Tugas Saya" value={formatNumber(summary?.tugasSaya ?? 0)} icon="clipboard" tone="warning" meta={`${ROLE_LABEL[auth.user?.role ?? 'VIEWER']} · tindakan menunggu`} />
  <StatCard label="Menunggu Verifikasi" value={formatNumber(summary?.perStatus.DIAJUKAN ?? 0)} icon="clock" tone="info" meta="Belum diperiksa Pengelola Barang" />
  <StatCard label="Menunggu Persetujuan" value={formatNumber(summary?.perStatus.DIVERIFIKASI ?? 0)} icon="checkCircle" tone="purple" meta="Siap diputuskan" />
  <StatCard label="Disetujui" value={formatNumber(summary?.perStatus.DISETUJUI ?? 0)} icon="check" tone="success" meta="Menunggu penyelesaian" />
</div>

<div class="card">
  <div class="tabs" role="tablist" aria-label="Tahap alur kerja">
    {#each TABS as item (item.key)}
      <button
        class="tab"
        class:is-active={tab === item.key}
        role="tab"
        aria-selected={tab === item.key}
        onclick={() => (tab = item.key)}
        type="button"
      >
        {item.label}
        <span class="tab__count">{formatNumber(tabCount(item.key))}</span>
      </button>
    {/each}
  </div>

  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:360px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor, judul, atau SKPD…" aria-label="Cari nomor, judul, atau SKPD" bind:value={q} oninput={onSearch} />
      </div>
      <select aria-label="Saring modul" class="select" style="width:190px" value={moduleFilter} onchange={(e) => (moduleFilter = e.currentTarget.value as WorkflowModule | '')}>
        <option value="">Semua modul</option>
        {#each WORKFLOW_MODULE_ORDER as module (module)}
          <option value={module}>{WORKFLOW_MODULES[module].label}</option>
        {/each}
      </select>
      <button class="btn btn--ghost btn--sm" disabled={!q && !moduleFilter && tab === 'tugas'} onclick={resetFilters}>
        <Icon name="refresh" size={14} /> Reset
      </button>
      <span class="grow"></span>
      <span class="text-sm text-muted">Nilai halaman ini:
        <strong>{formatRupiahCompact(pager.items.reduce((sum, item) => sum + (item.nilai ?? 0), 0))}</strong>
      </span>
    </div>
  </div>

  {#if pager.error}
    <div class="note note--danger" style="margin:14px 16px">
      <Icon name="alert" /><div class="grow">{pager.error}</div>
      <button class="btn btn--sm" onclick={refresh}>Coba lagi</button>
    </div>
  {/if}

  <DataTable
    columns={columns}
    rows={pager.items}
    loading={pager.loading}
    rowKey={(item) => `${item.module}-${item.id}`}
    sort={pager.sort}
    onsort={(key) => pager.toggleSort(key)}
    emptyTitle={tab === 'tugas' ? 'Tidak ada tugas menunggu' : 'Belum ada dokumen pada tahap ini'}
    emptyDescription={tab === 'tugas'
      ? 'Semua dokumen pada kewenangan Anda sudah ditindaklanjuti.'
      : 'Dokumen akan tampil di sini setelah masuk ke tahap alur kerja yang dipilih.'}
  >
    {#snippet row(item: WorkflowItem)}
      <tr>
        <td>
          <a class="primary mono" href={`#/alur-kerja/${item.module}/${item.id}`}>{item.nomor}</a>
          <div class="text-xs text-muted truncate" style="max-width:280px">{item.judul}</div>
          <span class="badge badge--outline badge--sm" style="margin-top:4px">{WORKFLOW_MODULES[item.module].label}</span>
        </td>
        <td><div class="truncate" style="max-width:200px">{item.skpdNama ?? '-'}</div></td>
        <td class="text-right nowrap primary">{item.nilai !== undefined ? formatRupiah(item.nilai) : '-'}</td>
        <td class="nowrap text-sm">
          {item.diajukanPada ? formatDate(item.diajukanPada) : '-'}
          {#if item.diajukanOleh}
            <div class="text-xs text-muted truncate" style="max-width:170px">{item.diajukanOleh}</div>
          {/if}
        </td>
        <td><StatusBadge status={item.status} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module={item.module}
              id={item.id}
              nomor={item.nomor}
              status={item.status}
              skpdNama={item.skpdNama}
              onupdated={refresh}
            />
            <button class="btn btn--ghost btn--icon btn--sm" onclick={() => openDetail(item)} title="Buka detail alur kerja" type="button">
              <Icon name="eye" size={15} />
            </button>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

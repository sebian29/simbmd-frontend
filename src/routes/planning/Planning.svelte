<script lang="ts">
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import { config } from '$lib/config'
  import type { RkbmdItem } from '$lib/types'
  import { JENIS_RKBMD_LABEL, rincianRkbmd } from '$lib/rkbmd'
  import { formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import KibBadge from '$lib/components/KibBadge.svelte'
  import RkbmdForm from '$lib/components/RkbmdForm.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'

  const pager = createPager<RkbmdItem>((query) => api.planning.list(query), { sort: 'diajukanPada,desc' })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state('')
  let showForm = $state(false)
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  /* Kolom khas tiap jenis dalam satu baris pendek. */
  const ringkas = (item: RkbmdItem): string => {
    const isi = Object.fromEntries(rincianRkbmd(item))
    const kunci = ['Kebutuhan riil', 'Usulan pemeliharaan', 'Bentuk pemanfaatan', 'Jangka waktu', 'Bentuk pemindahtanganan', 'Alasan']
    return kunci.filter((k) => isi[k]).map((k) => `${k}: ${isi[k]}`).join('. ') || '-'
  }

  const columns: Column[] = [
    { key: 'nomor', label: 'Nomor / Usulan', sortable: true },
    { key: 'skpdNama', label: 'SKPD' },
    { key: 'jenis', label: 'Jenis' },
    { key: 'jumlah', label: 'Jumlah', align: 'right' },
    { key: 'status', label: 'Status' },
    { key: 'aksi', label: '', align: 'right', width: '96px' },
  ]

  const STATUSES = [
    ['DRAFT', 'Draft'], ['DIAJUKAN', 'Diajukan'], ['DIVERIFIKASI', 'Diverifikasi'],
    ['DISETUJUI', 'Disetujui'], ['DITOLAK', 'Ditolak'], ['SELESAI', 'Selesai'],
  ]

  $effect(() => {
    void pager.load({ q: qDebounced, status })
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const reload = () => pager.load({ q: qDebounced, status })

  const tersimpan = () => {
    showForm = false
    pager.setPage(0)
    void reload()
  }
</script>

<PageHeader
  title="Perencanaan Kebutuhan BMD"
  subtitle={`Rencana Kebutuhan Barang Milik Daerah (RKBMD) Tahun Anggaran ${config.tahunAnggaran}`}
  icon="clipboard"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Perencanaan' }]}
>
  <span class="badge badge--brand">{formatNumber(pager.total)} usulan</span>
  <a class="btn btn--sm" href="#/perencanaan/cetak"><Icon name="printer" size={15} /> Cetak Format RKBMD</a>
  <button class="btn btn--primary btn--sm" onclick={() => (showForm = true)}>
    <Icon name="plus" size={15} /> Tambah Usulan
  </button>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>
    RKBMD diusulkan Pengguna Barang setelah Renja SKPD ditetapkan dan ditelaah Pengelola Barang,
    menurut Permendagri 19/2016 jo. 7/2024. Biaya tidak diisi di sini, anggarannya disusun di RKA SKPD.
  </span>
</div>

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:340px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor usulan atau nama barang…" aria-label="Cari nomor usulan atau nama barang" bind:value={q} oninput={onSearch} />
      </div>
      <select aria-label="Saring status" class="select" style="width:190px" value={status} onchange={(e) => (status = e.currentTarget.value)}>
        <option value="">Semua status</option>
        {#each STATUSES as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
      <button class="btn btn--ghost btn--sm" disabled={!q && !status} onclick={() => { q = ''; qDebounced = ''; status = '' }}>
        <Icon name="refresh" size={14} /> Reset
      </button>
    </div>
  </div>

  {#if pager.error}
    <div class="note note--danger" style="margin:14px 16px">
      <Icon name="alert" /><div class="grow">{pager.error}</div>
      <button class="btn btn--sm" onclick={reload}>Coba lagi</button>
    </div>
  {/if}

  <DataTable
    columns={columns}
    rows={pager.items}
    loading={pager.loading}
    rowKey={(item) => item.id}
    sort={pager.sort}
    onsort={(key) => pager.toggleSort(key)}
    emptyTitle="Belum ada usulan RKBMD"
    emptyDescription="Usulan kebutuhan barang akan tampil di sini setelah diajukan oleh SKPD."
  >
    {#snippet row(item: RkbmdItem)}
      <tr>
        <td>
          <div class="primary mono">{item.nomor}</div>
          <div class="text-xs text-muted">{item.namaBarang}</div>
          <div class="text-xs" style="max-width:260px">{ringkas(item)}</div>
        </td>
        <td><div class="truncate" style="max-width:190px">{item.skpdNama}</div></td>
        <td>
          <div class="row gap-8">
            <KibBadge kib={item.kib} />
            <span class="text-xs">{JENIS_RKBMD_LABEL[item.jenis]}</span>
          </div>
        </td>
        <td class="text-right nowrap">{formatNumber(item.jumlah)} {item.satuan}</td>
        <td><StatusBadge status={item.status} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module="RKBMD"
              id={item.id}
              nomor={item.nomor}
              status={item.status}
              skpdNama={item.skpdNama}
              onupdated={reload}
            />
            <a class="btn btn--ghost btn--icon btn--sm" href={`#/alur-kerja/RKBMD/${item.id}`} title="Buka detail alur kerja">
              <Icon name="eye" size={15} />
            </a>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

{#if showForm}
  <RkbmdForm onclose={() => (showForm = false)} onsaved={tersimpan} />
{/if}

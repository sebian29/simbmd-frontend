<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import type { Disposal } from '$lib/types'
  import { formatRupiah, formatDate, formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'
  import PenghapusanForm from '$lib/components/PenghapusanForm.svelte'

  const pager = createPager<Disposal>((query) => api.disposal.list(query), { sort: 'tanggalUsulan,desc' })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const CARA: Record<Disposal['cara'], string> = {
    PENJUALAN: 'Penjualan',
    TUKAR_MENUKAR: 'Tukar Menukar',
    HIBAH: 'Hibah',
    PEMUSNAHAN: 'Pemusnahan',
    SEBAB_LAIN: 'Sebab Lain',
  }

  const columns: Column[] = [
    { key: 'nomor', label: 'Nomor Usulan', sortable: true },
    { key: 'asetNama', label: 'Aset' },
    { key: 'cara', label: 'Cara Penghapusan' },
    { key: 'nilaiBuku', label: 'Nilai Buku', align: 'right', sortable: true },
    { key: 'tanggalUsulan', label: 'Tgl. Usulan', sortable: true },
    { key: 'status', label: 'Status' },
    { key: 'aksi', label: '', align: 'right', width: '100px' },
  ]

  $effect(() => {
    void pager.load({ q: qDebounced, status })
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const reload = () => pager.load({ q: qDebounced, status })

  let showForm = $state(false)
  const tersimpan = () => {
    showForm = false
    pager.setPage(0)
    void reload()
  }
</script>

<PageHeader
  title="Penghapusan &amp; Pemusnahan"
  subtitle="Usulan penghapusan BMD melalui penjualan, tukar menukar, hibah, atau pemusnahan"
  icon="trash"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Penghapusan' }]}
>
  <span class="badge badge--brand">{formatNumber(pager.total)} usulan</span>
  <button class="btn btn--primary btn--sm" onclick={() => (showForm = true)}>
    <Icon name="plus" size={15} /> Tambah Usulan
  </button>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>
    Penghapusan BMD hanya dapat dilakukan setelah mendapat persetujuan Pengelola Barang, kecuali
    penghapusan barang rusak berat yang didelegasikan. Pemusnahan wajib disertai berita acara.
  </span>
</div>

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:340px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor usulan atau aset…" aria-label="Cari nomor usulan atau aset" bind:value={q} oninput={onSearch} />
      </div>
      <select aria-label="Saring status" class="select" style="width:180px" value={status} onchange={(e) => (status = e.currentTarget.value)}>
        <option value="">Semua status</option>
        <option value="DRAFT">Draft</option>
        <option value="DIAJUKAN">Diajukan</option>
        <option value="DIVERIFIKASI">Diverifikasi</option>
        <option value="DISETUJUI">Disetujui</option>
        <option value="DITOLAK">Ditolak</option>
        <option value="SELESAI">Selesai</option>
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
    emptyTitle="Belum ada usulan penghapusan"
    emptyDescription="Usulan penghapusan aset akan tampil di sini setelah diajukan."
  >
    {#snippet row(item: Disposal)}
      <tr>
        <td>
          <div class="primary mono">{item.nomor}</div>
          <div class="text-xs text-muted truncate" style="max-width:160px">{item.skpdNama}</div>
        </td>
        <td>
          <div class="truncate" style="max-width:220px">{item.asetNama}</div>
          <div class="text-xs text-muted mono" title={item.kodeRegister}>{registerRingkas(item.kodeRegister)}</div>
        </td>
        <td><span class="badge badge--outline badge--sm">{CARA[item.cara]}</span></td>
        <td class="text-right nowrap primary">{formatRupiah(item.nilaiBuku)}</td>
        <td class="nowrap text-sm">{formatDate(item.tanggalUsulan)}</td>
        <td><StatusBadge status={item.status} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module="PENGHAPUSAN"
              id={item.id}
              nomor={item.nomor}
              status={item.status}
              skpdNama={item.skpdNama}
              onupdated={reload}
            />
            <a class="btn btn--ghost btn--icon btn--sm" href={`#/alur-kerja/PENGHAPUSAN/${item.id}`} title="Buka detail alur kerja">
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
  <PenghapusanForm onclose={() => (showForm = false)} onsaved={tersimpan} />
{/if}

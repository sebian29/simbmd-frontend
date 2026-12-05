<script lang="ts">
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import type { Procurement } from '$lib/types'
  import { formatRupiah, formatRupiahCompact, formatDate, formatNumber, formatPercent } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'

  const pager = createPager<Procurement>((query) => api.procurement.list(query), { sort: 'mulai,desc' })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const METODE: Record<Procurement['metode'], string> = {
    PENUNJUKAN_LANGSUNG: 'Penunjukan Langsung',
    PENGADAAN_LANGSUNG: 'Pengadaan Langsung',
    TENDER: 'Tender',
    E_PURCHASING: 'E-Purchasing',
    SWAKELOLA: 'Swakelola',
  }

  const columns: Column[] = [
    { key: 'nomor', label: 'Nomor / Paket', sortable: true },
    { key: 'skpdNama', label: 'SKPD' },
    { key: 'metode', label: 'Metode' },
    { key: 'nilaiKontrak', label: 'Nilai Kontrak', align: 'right', sortable: true },
    { key: 'progres', label: 'Progres', width: '150px' },
    { key: 'workflowStatus', label: 'Status Alur Kerja' },
  ]

  $effect(() => {
    void pager.load({ q: qDebounced, workflowStatus: status })
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const totalNilai = $derived(pager.items.reduce((sum, item) => sum + item.nilaiKontrak, 0))
</script>

<PageHeader
  title="Pengadaan Barang"
  subtitle="Realisasi pengadaan BMD dan progres kontrak penyedia"
  icon="cart"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pengadaan' }]}
>
  <span class="badge badge--brand">{formatNumber(pager.total)} paket</span>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>
    Pengadaan BMD dilaksanakan berdasarkan RKBMD yang telah disetujui dan berpedoman pada ketentuan
    pengadaan barang/jasa pemerintah. Hasil pengadaan wajib dicatat sebagai perolehan aset.
  </span>
</div>

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:340px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor atau paket pengadaan…" aria-label="Cari nomor atau paket pengadaan" bind:value={q} oninput={onSearch} />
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
      <span class="grow"></span>
      <span class="text-sm text-muted">Nilai halaman ini: <strong>{formatRupiahCompact(totalNilai)}</strong></span>
    </div>
  </div>

  {#if pager.error}
    <div class="note note--danger" style="margin:14px 16px">
      <Icon name="alert" /><div class="grow">{pager.error}</div>
      <button class="btn btn--sm" onclick={() => pager.load({ q: qDebounced, status })}>Coba lagi</button>
    </div>
  {/if}

  <DataTable
    columns={columns}
    rows={pager.items}
    loading={pager.loading}
    rowKey={(item) => item.id}
    sort={pager.sort}
    onsort={(key) => pager.toggleSort(key)}
    emptyTitle="Belum ada paket pengadaan"
    emptyDescription="Data pengadaan akan tampil setelah paket dibuat."
  >
    {#snippet row(item: Procurement)}
      <tr>
        <td>
          <div class="primary mono">{item.nomor}</div>
          <div class="text-xs text-muted truncate" style="max-width:250px">{item.paket}</div>
        </td>
        <td><div class="truncate" style="max-width:180px">{item.skpdNama}</div></td>
        <td><span class="badge badge--outline badge--sm">{METODE[item.metode]}</span></td>
        <td class="text-right nowrap primary">{formatRupiah(item.nilaiKontrak)}</td>
        <td>
          <div class="row gap-8">
            <div class="progress progress--sm grow" style="min-width:64px">
              <div
                class="progress__bar"
                class:progress__bar--success={item.progres >= 100}
                class:progress__bar--warning={item.progres > 0 && item.progres < 50}
                style="width:{item.progres}%"
              ></div>
            </div>
            <span class="text-xs nowrap">{formatPercent(item.progres)}</span>
          </div>
        </td>
        <td><StatusBadge status={item.workflowStatus} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module="PENGADAAN"
              id={item.id}
              nomor={item.nomor}
              status={item.workflowStatus}
              skpdNama={item.skpdNama}
              onupdated={() => pager.load({ q: qDebounced, workflowStatus: status })}
            />
            <a class="btn btn--ghost btn--icon btn--sm" href={`#/alur-kerja/PENGADAAN/${item.id}`} title="Buka detail alur kerja">
              <Icon name="eye" size={15} />
            </a>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

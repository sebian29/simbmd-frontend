<script lang="ts">
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import type { Utilization } from '$lib/types'
  import { formatRupiah, formatDate, formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'

  const pager = createPager<Utilization>((query) => api.utilization.list(query), { sort: 'periodeMulai,desc' })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const BENTUK: Record<Utilization['bentuk'], string> = {
    SEWA: 'Sewa',
    PINJAM_PAKAI: 'Pinjam Pakai',
    KSP: 'Kerja Sama Pemanfaatan',
    BOT: 'Bangun Guna Serah (BOT)',
    KSPI: 'Kerja Sama Penyediaan Infrastruktur',
    KERJA_SAMA_PEMANFAATAN: 'Kerja Sama Pemanfaatan',
  }

  const columns: Column[] = [
    { key: 'nomor', label: 'Nomor / Bentuk', sortable: true },
    { key: 'objek', label: 'Objek Pemanfaatan' },
    { key: 'mitra', label: 'Mitra' },
    { key: 'nilai', label: 'Nilai Perjanjian', align: 'right', sortable: true },
    { key: 'periode', label: 'Periode' },
    { key: 'workflowStatus', label: 'Status Alur Kerja' },
  ]

  $effect(() => {
    void pager.load({ q: qDebounced, workflowStatus: status })
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const sisaHari = (iso: string) =>
    Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)
</script>

<PageHeader
  title="Pemanfaatan BMD"
  subtitle="Sewa, pinjam pakai, kerja sama pemanfaatan, dan bentuk kerja sama lainnya"
  icon="handshake"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pemanfaatan' }]}
>
  <span class="badge badge--brand">{formatNumber(pager.total)} perjanjian</span>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>
    Pemanfaatan BMD dapat berupa sewa, pinjam pakai, kerja sama pemanfaatan (KSP), bangun guna serah,
    atau kerja sama penyediaan infrastruktur. Seluruh perjanjian wajib mendapat persetujuan Pengelola Barang.
  </span>
</div>

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:340px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor, objek, atau mitra…" aria-label="Cari nomor, objek, atau mitra" bind:value={q} oninput={onSearch} />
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
    emptyTitle="Belum ada perjanjian pemanfaatan"
    emptyDescription="Perjanjian sewa, pinjam pakai, atau KSP akan tampil di sini."
  >
    {#snippet row(item: Utilization)}
      <tr>
        <td>
          <div class="primary mono">{item.nomor}</div>
          <div class="text-xs text-muted">{BENTUK[item.bentuk]}</div>
        </td>
        <td><div class="truncate" style="max-width:190px">{item.objek}</div></td>
        <td><div class="truncate" style="max-width:190px">{item.mitra}</div></td>
        <td class="text-right nowrap primary">{formatRupiah(item.nilai)}</td>
        <td class="nowrap text-sm">
          {formatDate(item.periodeMulai)} s.d. {formatDate(item.periodeSelesai)}
          {#if item.status === 'BERJALAN' && sisaHari(item.periodeSelesai) <= 60 && sisaHari(item.periodeSelesai) >= 0}
            <div class="text-xs" style="color:var(--warning)">
              <Icon name="clock" size={11} /> berakhir dalam {sisaHari(item.periodeSelesai)} hari
            </div>
          {/if}
        </td>
        <td><StatusBadge status={item.workflowStatus} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module="PEMANFAATAN"
              id={item.id}
              nomor={item.nomor}
              status={item.workflowStatus}
              skpdNama={item.skpdNama}
              onupdated={() => pager.load({ q: qDebounced, workflowStatus: status })}
            />
            <a class="btn btn--ghost btn--icon btn--sm" href={`#/alur-kerja/PEMANFAATAN/${item.id}`} title="Buka detail alur kerja">
              <Icon name="eye" size={15} />
            </a>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

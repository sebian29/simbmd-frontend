<script lang="ts" generics="T extends { id: string; nomor: string; skpdNama: string; workflowStatus: WorkflowStatus }">
  import type { Snippet } from 'svelte'
  import type { PageQuery, RingkasanModul, WorkflowModule, WorkflowStatus } from '$lib/types'
  import type { Page } from '$lib/types'
  import { createPager } from '$lib/utils/pager.svelte'
  import { formatNumber } from '$lib/utils/format'
  import DataTable from './DataTable.svelte'
  import type { Column } from './table'
  import Pagination from './Pagination.svelte'
  import StatusBadge from './StatusBadge.svelte'
  import WorkflowActionBar from './WorkflowActionBar.svelte'
  import Icon from './Icon.svelte'

  interface Metrik {
    label: string
    nilai: string
    keterangan?: string
  }

  let {
    module,
    daftar,
    ringkasan,
    urutan,
    kolom,
    sel,
    metrik,
    jenisLabel,
    jenisOpsi,
    perhatianLabel,
    cariLabel,
    emptyTitle,
    emptyDescription,
    versi = 0,
  }: {
    module: WorkflowModule
    daftar: (query: PageQuery) => Promise<Page<T>>
    ringkasan: (query: Record<string, string>) => Promise<RingkasanModul>
    urutan: string
    /** Kolom data; status dan tindakan ditambahkan di sini. */
    kolom: Column[]
    /** Sel `<td data-label>` sesuai urutan kolom. */
    sel: Snippet<[T]>
    metrik: (r: RingkasanModul) => Metrik[]
    jenisLabel: string
    jenisOpsi: Record<string, string>
    /** Nama saringan untuk dokumen yang perlu ditindaklanjuti. */
    perhatianLabel: string
    cariLabel: string
    emptyTitle: string
    emptyDescription: string
    /** Naikkan untuk memuat ulang dari halaman pertama. */
    versi?: number
  } = $props()

  const STATUS: { kode: '' | WorkflowStatus; label: string }[] = [
    { kode: '', label: 'Semua' },
    { kode: 'DRAFT', label: 'Draft' },
    { kode: 'DIAJUKAN', label: 'Diajukan' },
    { kode: 'DIVERIFIKASI', label: 'Diverifikasi' },
    { kode: 'DISETUJUI', label: 'Disetujui' },
    { kode: 'SELESAI', label: 'Selesai' },
    { kode: 'DITOLAK', label: 'Ditolak' },
  ]

  // svelte-ignore state_referenced_locally
  const pager = createPager<T>((query) => daftar(query), { sort: urutan })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state<'' | WorkflowStatus>('')
  let jenis = $state('')
  let perhatian = $state(false)
  let angka = $state<RingkasanModul | null>(null)
  let timer: ReturnType<typeof setTimeout> | undefined
  let permintaan = 0

  const saringan = () => ({
    q: qDebounced,
    workflowStatus: status,
    jenis,
    perhatian: perhatian ? 'true' : '',
  })
  const adaSaringan = $derived(Boolean(q || status || jenis || perhatian))

  const muatRingkasan = async () => {
    const nomor = ++permintaan
    try {
      const hasil = await ringkasan({ q: qDebounced, jenis })
      if (nomor === permintaan) angka = hasil
    } catch {
      // Daftar di bawahnya sudah menampilkan galat dan tombol coba lagi.
      if (nomor === permintaan) angka = null
    }
  }

  $effect(() => {
    void versi
    void qDebounced
    void jenis
    void muatRingkasan()
  })

  $effect(() => {
    void versi
    void pager.load(saringan())
  })

  const reload = () => {
    void muatRingkasan()
    return pager.load(saringan())
  }

  const cari = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      pager.reset()
      qDebounced = q
    }, 300)
  }

  const pilihStatus = (kode: '' | WorkflowStatus) => {
    pager.reset()
    status = kode
  }

  const hapusSaringan = () => {
    clearTimeout(timer)
    pager.reset()
    q = qDebounced = jenis = ''
    status = ''
    perhatian = false
  }

  const kolomLengkap = $derived<Column[]>([
    ...kolom,
    { key: 'workflowStatus', label: 'Status' },
    { key: 'aksi', label: 'Tindakan', align: 'right' },
  ])
</script>

{#if angka}
  <dl class="ringkas card mb-16">
    {#each metrik(angka) as m (m.label)}
      <div class="ringkas__item">
        <dt>{m.label}</dt>
        <dd>{m.nilai}</dd>
        {#if m.keterangan}<dd class="ringkas__ket">{m.keterangan}</dd>{/if}
      </div>
    {/each}
    <div class="ringkas__item">
      <dt>{perhatianLabel}</dt>
      <dd>{formatNumber(angka.perhatian)}</dd>
      <dd class="ringkas__ket">
        {#if angka.perhatian || perhatian}
          <button type="button" class="tautan" aria-pressed={perhatian} onclick={() => { pager.reset(); perhatian = !perhatian }}>
            {perhatian ? 'Tampilkan semua' : 'Lihat dokumennya'}
          </button>
        {:else}
          Tidak ada
        {/if}
      </dd>
    </div>
  </dl>
{/if}

<div class="card">
  <div class="status" role="group" aria-label="Saring menurut status alur kerja">
    {#each STATUS as s (s.kode)}
      <button type="button" class="status__tombol" aria-pressed={status === s.kode} onclick={() => pilihStatus(s.kode)}>
        {s.label}
        {#if angka}<span class="status__jumlah">{formatNumber(s.kode ? (angka.perStatus[s.kode] ?? 0) : angka.jumlah)}</span>{/if}
      </button>
    {/each}
  </div>

  <div class="saring">
    <div class="input-group saring__cari">
      <Icon name="search" />
      <input class="input" placeholder={cariLabel} aria-label={cariLabel} bind:value={q} oninput={cari} />
    </div>
    <select class="select saring__jenis" aria-label={jenisLabel} value={jenis} onchange={(e) => { pager.reset(); jenis = e.currentTarget.value }}>
      <option value="">{jenisLabel}</option>
      {#each Object.entries(jenisOpsi) as [kode, label] (kode)}<option value={kode}>{label}</option>{/each}
    </select>
    {#if adaSaringan}
      <button type="button" class="btn btn--ghost btn--sm" onclick={hapusSaringan}><Icon name="x" size={14} /> Hapus saringan</button>
    {/if}
  </div>

  {#if pager.error}
    <div class="note note--danger" style="margin:14px 16px">
      <Icon name="alert" /><div class="grow">{pager.error}</div>
      <button class="btn btn--sm" onclick={reload}>Coba lagi</button>
    </div>
  {/if}

  <div class="daftar">
    <DataTable
      columns={kolomLengkap}
      rows={pager.items}
      loading={pager.loading}
      rowKey={(item) => item.id}
      sort={pager.sort}
      onsort={(key) => pager.toggleSort(key)}
      emptyTitle={adaSaringan ? 'Tidak ada yang cocok' : emptyTitle}
      emptyDescription={adaSaringan ? 'Ubah kata pencarian atau hapus saringan.' : emptyDescription}
    >
      {#snippet row(item: T)}
        <tr>
          {@render sel(item)}
          <td data-label="Status"><StatusBadge status={item.workflowStatus} size="sm" /></td>
          <td data-label="Tindakan">
            <div class="tindakan">
              <WorkflowActionBar
                {module}
                id={item.id}
                nomor={item.nomor}
                status={item.workflowStatus}
                skpdNama={item.skpdNama}
                onupdated={reload}
              />
            </div>
          </td>
        </tr>
      {/snippet}
    </DataTable>
  </div>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

<style>
  .ringkas { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); margin-top: 0; overflow: hidden; }
  /* Garis pemisah digambar lewat bayangan agar tetap rapi saat item turun baris. */
  .ringkas__item { padding: 14px 18px; box-shadow: -1px 0 0 var(--border), 0 -1px 0 var(--border); }
  dt { font-size: 12px; color: var(--muted); font-weight: 550; }
  dd { margin: 4px 0 0; font-size: 19px; font-weight: 700; font-variant-numeric: tabular-nums; }
  dd.ringkas__ket { margin-top: 2px; font-size: 12px; font-weight: 400; color: var(--muted); }
  .tautan { border: 0; background: none; padding: 0; color: var(--brand); font: inherit; text-decoration: underline; cursor: pointer; }

  .status { display: flex; gap: 2px; padding: 0 10px; overflow-x: auto; border-bottom: 1px solid var(--border); }
  .status__tombol {
    display: inline-flex; align-items: center; gap: 6px; min-height: 44px; padding: 0 10px;
    border: 0; border-bottom: 2px solid transparent; background: none; color: var(--muted);
    font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer;
  }
  .status__tombol:hover { color: var(--text); }
  .status__tombol[aria-pressed='true'] { color: var(--text); font-weight: 650; border-bottom-color: var(--brand); }
  .status__jumlah { font-size: 11px; font-variant-numeric: tabular-nums; padding: 1px 6px; border-radius: 4px; background: var(--surface-2); }

  .saring { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--border); }
  .saring__cari { flex: 1 1 240px; max-width: 360px; }
  .saring__jenis { width: auto; min-width: 190px; }
  .tindakan { display: flex; justify-content: flex-end; }
  .tindakan :global(.cell-actions) { flex-wrap: nowrap; }

  .daftar :global(td) { vertical-align: top; }
  .daftar :global(.judul) { display: block; min-width: 180px; max-width: 320px; font-weight: 600; }
  .daftar :global(a.judul) { color: var(--text); }
  .daftar :global(a.judul:hover) { color: var(--brand); text-decoration: underline; }
  .daftar :global(.sub) { display: block; margin-top: 2px; font-size: 12px; color: var(--muted); }
  .daftar :global(.sub--peringatan) { color: var(--danger); font-weight: 600; }

  @media (max-width: 760px) {
    .daftar :global(thead) { display: none; }
    .daftar :global(table), .daftar :global(tbody), .daftar :global(tr), .daftar :global(td) { display: block; width: 100%; }
    .daftar :global(tr) { padding: 10px 0; border-bottom: 1px solid var(--border); }
    .daftar :global(td) { border: 0; padding: 4px 16px; text-align: left; white-space: normal; }
    .daftar :global(td[data-label])::before { content: attr(data-label); display: block; font-size: 11px; color: var(--muted); }
    .daftar :global(.judul) { max-width: none; }
    .tindakan { justify-content: flex-start; }
    .saring__cari, .saring__jenis { max-width: none; width: 100%; }
  }
</style>

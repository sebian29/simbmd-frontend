<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import type { PejabatDaerah } from '$lib/setup'
  import { toast } from '$lib/stores/toast.svelte'
  import { config } from '$lib/config'
  import type {
    Asset,
    AssetMutation,
    Disposal,
    Maintenance,
    OpnameSession,
    Page,
    Skpd,
    Utilization,
  } from '$lib/types'
  import { KIB_REF } from '$lib/types'
  import {
    LAPORAN_DEFS,
    buildLaporan,
    type LaporanFilter,
    type LaporanJenis,
  } from '$lib/utils/laporan'
  import { formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import LaporanBmdDocument from '$lib/components/LaporanBmdDocument.svelte'

  interface LaporanData {
    assets: Asset[]
    mutations: AssetMutation[]
    opname: OpnameSession[]
    utilizations: Utilization[]
    disposals: Disposal[]
    maintenance: Maintenance[]
  }

  const KOSONG: LaporanData = {
    assets: [],
    mutations: [],
    opname: [],
    utilizations: [],
    disposals: [],
    maintenance: [],
  }

  let jenis = $state<LaporanJenis>('REKAP_BMD')
  let skpdId = $state('')
  let kib = $state('')
  let tahun = $state('')
  let tahunDari = $state('')
  let tahunSampai = $state('')
  let dari = $state('')
  let sampai = $state('')
  let skpdList = $state<Skpd[]>([])
  let data = $state<LaporanData>(KOSONG)
  let generatedAt = $state(new Date())
  let pejabat = $state<PejabatDaerah>()
  let loading = $state(true)
  let error = $state('')
  let requestSeq = 0

  const tahunOptions = $derived(
    Array.from({ length: 8 }, (_, index) => config.tahunAnggaran - index),
  )

  const filter = $derived<LaporanFilter>({
    skpdId: skpdId || undefined,
    kib: kib || undefined,
    tahun: tahun || undefined,
    tahunDari: tahunDari || undefined,
    tahunSampai: tahunSampai || undefined,
    dari: dari || undefined,
    sampai: sampai || undefined,
  })

  const filterKey = $derived(
    `${skpdId}|${kib}|${tahun}|${tahunDari}|${tahunSampai}|${dari}|${sampai}`
  )

  const showKib = $derived(jenis !== 'OPNAME' && jenis !== 'PEMANFAATAN_PENGHAPUSAN' && jenis !== 'PEMELIHARAAN')
  const showRentang = $derived(
    jenis === 'MUTASI' || jenis === 'PEMANFAATAN_PENGHAPUSAN' || jenis === 'PENYUSUTAN' || jenis === 'PEMELIHARAAN',
  )
  const showTahunSingle = $derived(jenis !== 'PENYUSUTAN')
  const activeFilterCount = $derived(
    [skpdId, kib, tahun, tahunDari, tahunSampai, dari, sampai].filter(Boolean).length,
  )

  const def = $derived(LAPORAN_DEFS.find((item) => item.jenis === jenis) ?? LAPORAN_DEFS[0])

  const dokumen = $derived(
    buildLaporan(jenis, {
      assets: data.assets,
      mutations: data.mutations,
      opname: data.opname,
      utilizations: data.utilizations,
      disposals: data.disposals,
      maintenance: data.maintenance,
      skpdList,
      pejabat,
      filter,
      generatedAt,
    }),
  )

  const load = async () => {
    const seq = ++requestSeq
    const snapshot = { ...filter }
    loading = true
    error = ''
    try {
      const fetchAll = async <T>(
        fetcher: (page: number, size: number) => Promise<Page<T>>,
        size: number,
      ): Promise<T[]> => {
        const first = await fetcher(0, size)
        const items = [...first.content]
        let page = 1
        while (items.length < first.page.totalElements && page < 100) {
          const next = await fetcher(page, size)
          if (next.content.length === 0) break
          items.push(...next.content)
          page += 1
        }
        return items
      }

      const [assets, mutations, opname, utilizations, disposals, maintenance] = await Promise.all([
        fetchAll(
          (page, size) =>
            api.assets.list({
              page,
              size,
              skpdId: snapshot.skpdId,
              kib: snapshot.kib,
              tahun: jenis === 'PENYUSUTAN' && (snapshot.tahunDari || snapshot.tahunSampai) ? undefined : snapshot.tahun,
            }),
          500,
        ),
        api.reports.mutations({
          skpdId: snapshot.skpdId,
          kib: snapshot.kib,
          tahun: snapshot.tahun,
          dari: snapshot.dari,
          sampai: snapshot.sampai,
        }),
        fetchAll((page, size) => api.inventory.opname({ page, size }), 200),
        fetchAll((page, size) => api.utilization.list({ page, size }), 200),
        fetchAll((page, size) => api.disposal.list({ page, size }), 200),
        fetchAll((page, size) => api.maintenance.list({ page, size }), 200),
      ])
      if (seq !== requestSeq) return
      data = { assets, mutations, opname, utilizations, disposals, maintenance }
      generatedAt = new Date()
    } catch (err) {
      if (seq !== requestSeq) return
      error = (err as { messageForUser?: string }).messageForUser ?? 'Gagal memuat data laporan.'
    } finally {
      if (seq === requestSeq) loading = false
    }
  }

  $effect(() => {
    void filterKey
    void load()
  })

  onMount(async () => {
    api.settings.instansi().then(
      (r) => (pejabat = r.pejabat),
      () => toast.error('Pejabat penanda tangan gagal dimuat. Muat ulang halaman sebelum mencetak.'),
    )
    try {
      skpdList = await api.master.skpd()
    } catch {
      skpdList = []
    }
  })

  const pilihLaporan = (next: LaporanJenis) => {
    jenis = next
    if (next === 'OPNAME' || next === 'PEMANFAATAN_PENGHAPUSAN' || next === 'PEMELIHARAAN') kib = ''
    if (next === 'PENYUSUTAN') {
      tahun = ''
    }
    if (next !== 'MUTASI' && next !== 'PEMANFAATAN_PENGHAPUSAN' && next !== 'PEMELIHARAAN') {
      dari = ''
      sampai = ''
    }
    if (next !== 'PENYUSUTAN') {
      tahunDari = ''
      tahunSampai = ''
    }
  }

  const resetFilter = () => {
    skpdId = ''
    kib = ''
    tahun = ''
    tahunDari = ''
    tahunSampai = ''
    dari = ''
    sampai = ''
  }

  const cetak = () => {
    if (loading || error) return
    window.print()
  }
</script>

<PageHeader
  title="Laporan BMD"
  subtitle="Laporan resmi penatausahaan Barang Milik Daerah sesuai Permendagri 47/2021"
  icon="file"
  breadcrumbs={[
    { label: 'Beranda', href: '#/' },
    { label: 'Pelaporan' },
    { label: 'Laporan BMD' },
  ]}
>
  <button class="btn btn--primary btn--sm" onclick={cetak} disabled={loading || Boolean(error)}>
    <Icon name="printer" size={15} /> Cetak PDF
  </button>
</PageHeader>

<div class="laporan-picker" role="tablist" aria-label="Jenis laporan">
  {#each LAPORAN_DEFS as item (item.jenis)}
    <button
      type="button"
      class="laporan-pick"
      class:is-active={jenis === item.jenis}
      role="tab"
      aria-selected={jenis === item.jenis}
      onclick={() => pilihLaporan(item.jenis)}
    >
      <span class="laporan-pick__icon"><Icon name={item.ikon} size={18} /></span>
      <span class="laporan-pick__body">
        <span class="laporan-pick__title">{item.judul}</span>
        <span class="laporan-pick__desc">{item.ringkas}</span>
      </span>
      {#if jenis === item.jenis}
        <span class="laporan-pick__check"><Icon name="checkCircle" size={16} /></span>
      {/if}
    </button>
  {/each}
</div>

<div class="card laporan-controls">
  <div class="card__body" style="padding:14px 16px">
    <div class="filter-grid filter-grid--laporan">
      <div class="field">
        <label class="field__label" for="lap-skpd">Pengguna Barang (SKPD)</label>
        <select id="lap-skpd" class="select" bind:value={skpdId}>
          <option value="">Seluruh SKPD</option>
          {#each skpdList as skpd (skpd.id)}
            <option value={skpd.id}>{skpd.singkatan} - {skpd.nama}</option>
          {/each}
        </select>
      </div>

      {#if showKib}
        <div class="field">
          <label class="field__label" for="lap-kib">Golongan KIB</label>
          <select id="lap-kib" class="select" bind:value={kib}>
            <option value="">Semua golongan dan pos</option>
            {#each Object.entries(KIB_REF) as [code, ref] (code)}
              <option value={code}>KIB {code} - {ref.nama}</option>
            {/each}
            <option value="LAIN">Aset Lainnya</option>
            <option value="SEJARAH">Aset Bersejarah</option>
          </select>
        </div>
      {/if}

      {#if showTahunSingle}
        <div class="field">
          <label class="field__label" for="lap-tahun">Tahun Perolehan</label>
          <select id="lap-tahun" class="select" bind:value={tahun}>
            <option value="">Semua tahun</option>
            {#each tahunOptions as option (option)}
              <option value={String(option)}>{option}</option>
            {/each}
          </select>
        </div>
      {/if}

      {#if jenis === 'PENYUSUTAN'}
        <div class="field">
          <label class="field__label" for="lap-tahun-dari">Tahun Dari</label>
          <select id="lap-tahun-dari" class="select" bind:value={tahunDari}>
            <option value="">Awal</option>
            {#each tahunOptions as option (option)}
              <option value={String(option)}>{option}</option>
            {/each}
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="lap-tahun-sampai">Tahun Sampai</label>
          <select id="lap-tahun-sampai" class="select" bind:value={tahunSampai}>
            <option value="">Sekarang</option>
            {#each tahunOptions as option (option)}
              <option value={String(option)}>{option}</option>
            {/each}
          </select>
        </div>
      {/if}

      {#if showRentang}
        <div class="field">
          <label class="field__label" for="lap-dari">Dari Tanggal</label>
          <input id="lap-dari" class="input" type="date" bind:value={dari} />
        </div>
        <div class="field">
          <label class="field__label" for="lap-sampai">Sampai Tanggal</label>
          <input id="lap-sampai" class="input" type="date" bind:value={sampai} />
        </div>
      {/if}

      <button class="btn btn--ghost" onclick={resetFilter} disabled={activeFilterCount === 0}>
        <Icon name="refresh" size={15} /> Reset
      </button>
    </div>
  </div>
</div>

{#if error}
  <div class="note note--danger mb-16">
    <Icon name="alert" />
    <div class="grow">{error}</div>
    <button class="btn btn--sm" onclick={() => load()}>Coba lagi</button>
  </div>
{/if}

<div class="laporan-preview">
  <div class="laporan-preview__head">
    <div>
      <div class="section-title">Pratinjau Dokumen</div>
      <div class="text-sm text-muted">
        {def.judul} · {formatNumber(dokumen.jumlahBaris)} baris data
        {#if activeFilterCount > 0}
          · <span class="badge badge--brand badge--sm">{activeFilterCount} filter aktif</span>
        {/if}
      </div>
    </div>
    <div class="row gap-8" style="align-items:center">
      {#if loading}
        <span class="text-xs text-muted">Memuat data…</span>
      {/if}
      <span class="badge badge--sm">A4 Portrait</span>
      <span class="badge badge--sm">Permendagri 47/2021</span>
    </div>
  </div>

  {#if loading && data.assets.length === 0 && data.opname.length === 0}
    <div class="laporan-loading">
      <Icon name="loader" size={20} />
      <span>Menyiapkan dokumen laporan…</span>
    </div>
  {:else}
    <div class="laporan-preview__scroll">
      <div class="laporan-preview__paper">
        <LaporanBmdDocument {dokumen} printDate={generatedAt} />
      </div>
    </div>
  {/if}
</div>

<div class="laporan-print-only" aria-hidden="true">
  <LaporanBmdDocument {dokumen} printDate={generatedAt} />
</div>

<style>
  .laporan-picker {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12px;
    margin-bottom: 16px;
  }

  .laporan-pick {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    text-align: left;
    padding: 12px 13px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    color: var(--text);
    cursor: pointer;
    transition: border-color 120ms ease, box-shadow 120ms ease, background 120ms ease;
  }

  .laporan-pick:hover {
    border-color: var(--brand);
    background: var(--surface-2);
  }

  .laporan-pick.is-active {
    border-color: var(--brand);
    box-shadow: var(--ring);
    background: var(--brand-soft);
  }

  .laporan-pick__icon {
    flex: none;
    width: 30px;
    height: 30px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--surface-3);
    color: var(--brand);
  }

  .laporan-pick__body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .laporan-pick__title {
    font-size: 12.5px;
    font-weight: 700;
  }

  .laporan-pick__desc {
    font-size: 11px;
    color: var(--muted);
    line-height: 1.35;
  }

  .laporan-pick__check {
    flex: none;
    color: var(--brand);
    margin-top: 1px;
  }

  .laporan-preview {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
  }

  .laporan-preview__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border);
  }

  .laporan-preview__scroll {
    max-height: 76vh;
    overflow: auto;
    background: var(--surface-3);
    padding: 18px;
  }

  .laporan-preview__paper {
    background: #ffffff;
    box-shadow: 0 6px 22px rgba(0, 0, 0, 0.14);
    border-radius: 2px;
    min-width: 720px;
  }

  .laporan-loading {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 48px 16px;
    color: var(--muted);
    font-size: 13px;
  }

  .laporan-loading :global(svg) {
    animation: lap-spin 900ms linear infinite;
  }

  @keyframes lap-spin {
    to { transform: rotate(360deg); }
  }

  .laporan-print-only {
    display: none;
  }

  @media (max-width: 1100px) {
    .laporan-picker {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 680px) {
    .laporan-picker {
      grid-template-columns: 1fr;
    }

    .laporan-preview__paper {
      min-width: 640px;
    }
  }

  @media print {
    .laporan-picker,
    .laporan-controls,
    .laporan-preview {
      display: none !important;
    }

    .laporan-print-only {
      display: block !important;
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
    }
  }
</style>

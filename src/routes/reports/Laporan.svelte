<script lang="ts">
  import { onMount, untrack } from 'svelte'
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
    type LaporanDokumen,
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
  let tahunPelaporan = $state(String(config.tahunAnggaran))
  let dari = $state('')
  let sampai = $state('')
  let skpdList = $state<Skpd[]>([])
  // $state.raw: proxy mendalam terlalu mahal untuk ribuan baris yang hanya dibaca.
  let data = $state.raw<LaporanData>(KOSONG)
  let dokumenServer = $state.raw<LaporanDokumen>()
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
    tahunPelaporan: jenis === 'PENYUSUTAN' ? tahunPelaporan : undefined,
    dari: dari || undefined,
    sampai: sampai || undefined,
  })

  const kunciMuat = $derived(
    `${jenis}|${skpdId}|${kib}|${tahun}|${tahunDari}|${tahunSampai}|${jenis === 'PENYUSUTAN' ? tahunPelaporan : ''}|${dari}|${sampai}`,
  )

  const showKib = $derived(jenis !== 'OPNAME' && jenis !== 'PEMANFAATAN_PENGHAPUSAN' && jenis !== 'PEMELIHARAAN')
  const showRentang = $derived(
    jenis === 'MUTASI' || jenis === 'PEMANFAATAN_PENGHAPUSAN' || jenis === 'PENYUSUTAN' || jenis === 'PEMELIHARAAN',
  )
  const showTahunSingle = $derived(jenis !== 'PENYUSUTAN')
  const labelTahun = $derived(
    jenis === 'OPNAME' ? 'Tahun Opname'
      : jenis === 'PEMANFAATAN_PENGHAPUSAN' ? 'Tahun Perjanjian / Usulan'
      : jenis === 'PEMELIHARAAN' ? 'Tahun Pelaksanaan'
      : 'Tahun Perolehan',
  )
  const activeFilterCount = $derived(
    [skpdId, kib, tahun, tahunDari, tahunSampai, dari, sampai].filter(Boolean).length,
  )

  const def = $derived(LAPORAN_DEFS.find((item) => item.jenis === jenis) ?? LAPORAN_DEFS[0])

  const dokumen = $derived(
    dokumenServer?.jenis === jenis
      ? dokumenServer
      : buildLaporan(jenis, { ...data, skpdList, pejabat, filter, generatedAt }),
  )
  const belumAdaDokumen = $derived(
    config.useMock ? dokumenServer?.jenis !== jenis : data.assets.length === 0 && data.opname.length === 0,
  )

  /** Hanya untuk mode backend: gabungkan seluruh halaman, paling banyak 100 halaman. */
  async function fetchAll<T>(fetcher: (page: number, size: number) => Promise<Page<T>>, size: number): Promise<T[]> {
    const first = await fetcher(0, size)
    const items = [...first.content]
    let page = 1
    if (first.page.totalElements > size * 100) {
      toast.error(`Data terlalu besar. Hanya ${formatNumber(size * 100)} dari ${formatNumber(first.page.totalElements)} baris yang dimuat.`)
    }
    while (items.length < first.page.totalElements && page < 100) {
      const next = await fetcher(page, size)
      if (next.content.length === 0) break
      items.push(...next.content)
      page += 1
    }
    return items
  }

  const load = async () => {
    const seq = ++requestSeq
    const snapshot = { ...filter }
    loading = true
    error = ''
    try {
      if (config.useMock) {
        const hasil = await api.reports.dokumen({ jenis, ...snapshot })
        if (seq !== requestSeq) return
        dokumenServer = hasil
        generatedAt = new Date()
        return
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
    void kunciMuat
    untrack(() => void load())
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
    tahunPelaporan = String(config.tahunAnggaran)
    dari = ''
    sampai = ''
  }

  const PDF_SERVER = {
    KIB: { nama: 'assets', berkas: 'daftar-barang', label: 'Unduh daftar barang' },
    MUTASI: { nama: 'mutations', berkas: 'mutasi', label: 'Unduh daftar mutasi' },
    PENYUSUTAN: { nama: 'depreciation', berkas: 'penyusutan', label: 'Unduh daftar penyusutan' },
  } as const

  const unduhan = $derived(
    config.useMock ? undefined : PDF_SERVER[jenis as keyof typeof PDF_SERVER],
  )
  let mengunduh = $state(false)

  const unduhPdf = async () => {
    if (!unduhan || mengunduh) return
    mengunduh = true
    try {
      const blob = await api.reports.pdf(unduhan.nama, { ...filter })
      const url = URL.createObjectURL(blob)
      const tautan = document.createElement('a')
      tautan.href = url
      tautan.download = `${unduhan.berkas}-${new Date().toLocaleDateString('en-CA')}.pdf`
      tautan.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal mengunduh PDF.')
    } finally {
      mengunduh = false
    }
  }

  let lebarWadah = $state(0)
  /** Kertas diperkecil agar pas di layar, tetapi tidak sampai teksnya tak terbaca. */
  const skala = $derived(lebarWadah ? Math.max(0.7, Math.min(1, (lebarWadah - 36) / (dokumen.lanskap ? 1040 : 720))) : 1)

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
  {#if unduhan}
    <button class="btn btn--sm" onclick={unduhPdf} disabled={mengunduh} aria-busy={mengunduh}>
      <Icon name={mengunduh ? 'loader' : 'download'} size={15} />
      {mengunduh ? 'Mengunduh…' : `${unduhan.label} (PDF)`}
    </button>
  {/if}
  <button class="btn btn--primary btn--sm" onclick={cetak} disabled={loading || Boolean(error) || belumAdaDokumen && config.useMock}>
    <Icon name="printer" size={15} /> Cetak PDF
  </button>
</PageHeader>

<div class="card laporan-controls">
  <div class="jenis" role="group" aria-label="Jenis laporan">
    {#each LAPORAN_DEFS as item (item.jenis)}
      <button type="button" class="jenis__pilih" class:is-active={jenis === item.jenis} aria-pressed={jenis === item.jenis} onclick={() => pilihLaporan(item.jenis)}>
        <Icon name={item.ikon} size={15} /> {item.judul}
      </button>
    {/each}
  </div>
  <div class="jenis-ringkas">
    <label class="field__label" for="lap-jenis">Jenis laporan</label>
    <select id="lap-jenis" class="select" value={jenis} onchange={(e) => pilihLaporan(e.currentTarget.value as LaporanJenis)}>
      {#each LAPORAN_DEFS as item (item.jenis)}
        <option value={item.jenis}>{item.judul}</option>
      {/each}
    </select>
  </div>
  <p class="keterangan">{def.ringkas}</p>
  <div class="saringan">

      <div class="field saringan__skpd">
        <label class="field__label" for="lap-skpd">Pengguna Barang (SKPD)</label>
        <select id="lap-skpd" class="select" bind:value={skpdId}>
          <option value="">Seluruh SKPD</option>
          {#each skpdList as skpd (skpd.id)}
            <option value={skpd.id}>{skpd.kode} - {skpd.nama}</option>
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
          <label class="field__label" for="lap-tahun">{labelTahun}</label>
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
          <label class="field__label" for="lap-tahun-pelaporan">Tahun Pelaporan</label>
          <select id="lap-tahun-pelaporan" class="select" bind:value={tahunPelaporan}>
            {#each tahunOptions as option (option)}
              <option value={String(option)}>{option}</option>
            {/each}
          </select>
        </div>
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
      <span class="badge badge--sm">{dokumen.lanskap ? 'A4 Landscape' : 'A4 Portrait'}</span>
      <span class="badge badge--sm">Permendagri 47/2021</span>
    </div>
  </div>

  {#if loading && belumAdaDokumen}
    <div class="laporan-loading">
      <Icon name="loader" size={20} />
      <span>Menyiapkan dokumen laporan…</span>
    </div>
  {:else}
    <div class="laporan-preview__scroll" bind:clientWidth={lebarWadah}>
      <div class="laporan-preview__paper" class:is-lanskap={dokumen.lanskap} style:zoom={skala}>
        <LaporanBmdDocument {dokumen} printDate={generatedAt} />
      </div>
    </div>
  {/if}
</div>

<div class="laporan-print-only" aria-hidden="true">
  <LaporanBmdDocument {dokumen} printDate={generatedAt} />
</div>

<style>
  .laporan-controls { margin-bottom: 16px; }
  .jenis { display: flex; flex-wrap: wrap; gap: 6px; padding: 12px 16px 0; }
  .jenis__pilih {
    display: inline-flex; align-items: center; gap: 7px; min-height: 40px; padding: 0 12px;
    border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--surface);
    color: var(--text); font-size: 12.5px; font-weight: 550; cursor: pointer;
  }
  .jenis__pilih:hover { border-color: var(--brand); }
  .jenis__pilih:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
  .jenis__pilih.is-active { border-color: var(--brand); background: var(--brand-soft); color: var(--brand); font-weight: 700; }
  .jenis-ringkas { display: none; padding: 12px 16px 0; }
  .keterangan { margin: 0; padding: 10px 16px; font-size: 12.5px; color: var(--muted); border-bottom: 1px solid var(--border); }
  .saringan { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; padding: 14px 16px; }
  .saringan > :global(.field) { flex: 1 1 180px; max-width: 260px; }
  .saringan > :global(.saringan__skpd) { flex: 2 1 280px; max-width: 420px; }
  .saringan > :global(.btn) { min-height: 40px; }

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

  .laporan-preview__paper.is-lanskap {
    min-width: 1040px;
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

  @media (max-width: 680px) {
    .jenis { display: none; }
    .jenis-ringkas { display: flex; flex-direction: column; gap: 6px; }
    .saringan > :global(.field) { flex-basis: 100%; max-width: none; }
    .laporan-preview__paper { min-width: 640px; }
  }

  @media print {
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

<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { onMount } from 'svelte'
  import qrcode from 'qrcode-generator'
  import { api } from '$lib/api'
  import { config } from '$lib/config'
  import { instansi } from '$lib/stores/instansi.svelte'
  import { router } from '$lib/router.svelte'
  import { KIB_REF, type Asset, type Skpd } from '$lib/types'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'

  const BATAS = 500
  const UKURAN = {
    besar: { label: 'Besar, 90 x 50 mm (2 kolom)', lebar: 90, tinggi: 50 },
    kecil: { label: 'Kecil, 62 x 38 mm (3 kolom)', lebar: 62, tinggi: 38 },
  }

  let skpdList = $state<Skpd[]>([])
  let hasil = $state<Asset[]>([])
  let total = $state(0)
  let terpilih = $state<Asset[]>([])
  let q = $state('')
  let skpdId = $state('')
  let kib = $state('')
  let ukuran = $state<keyof typeof UKURAN>('besar')
  let loading = $state(true)
  let error = $state('')
  let logo = $derived(instansi.profil?.logo ?? null)
  let urutan = 0

  const alamat = config.publicUrl || `${window.location.origin}${window.location.pathname}`.replace(/\/+$/, '')
  const alamatLokal = /\/\/(localhost|127\.0\.0\.1)/.test(alamat)
  const tautan = (aset: Asset) => `${alamat}/#/aset/${aset.id}`

  const qrSvg = (teks: string) => {
    const qr = qrcode(0, 'M')
    qr.addData(teks)
    qr.make()
    // Margin 4 modul adalah zona tenang minimum agar kode terbaca pemindai.
    return qr.createSvgTag({ cellSize: 4, margin: 16, scalable: true })
  }

  const dipilih = $derived(new Set(terpilih.map((a) => a.id)))

  const muat = async () => {
    const seq = ++urutan
    loading = true
    error = ''
    try {
      const page = await api.assets.list({ q: q.trim(), skpdId, kib, page: 0, size: BATAS, sort: 'kodeRegister,asc' })
      if (seq !== urutan) return
      hasil = page.content.filter((a) => a.status !== 'DIHAPUSKAN' && a.status !== 'DIMUSNAHKAN')
      total = page.page.totalElements
    } catch (err) {
      if (seq === urutan) error = (err as { messageForUser?: string }).messageForUser ?? 'Gagal memuat data aset.'
    } finally {
      if (seq === urutan) loading = false
    }
  }

  const cari = (event: SubmitEvent) => {
    event.preventDefault()
    muat()
  }

  const toggle = (aset: Asset) => {
    terpilih = dipilih.has(aset.id) ? terpilih.filter((a) => a.id !== aset.id) : [...terpilih, aset]
  }

  const pilihSemua = () => {
    terpilih = [...terpilih, ...hasil.filter((a) => !dipilih.has(a.id))]
  }

  onMount(async () => {
    const asetId = router.query.aset
    try {
      skpdList = await api.master.skpd()
      if (asetId) terpilih = [await api.assets.get(String(asetId))]
    } catch {
      /* galat daftar aset ditampilkan oleh muat() */
    }
    await muat()
  })
</script>

<div class="layar">
  <PageHeader
    title="Label Aset"
    subtitle="Stiker berisi logo, nama barang, kode label, NIBAR, nomor register, dan QR code"
    icon="printer"
    breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Label Aset' }]}
  />

  <section class="card card__body mb-16">
    <form class="saring" onsubmit={cari}>
      <label class="field">
        <span class="field__label">Pencarian</span>
        <input class="input" type="search" placeholder="Nama, kode label, register, atau NIBAR" bind:value={q} />
      </label>
      <label class="field">
        <span class="field__label">SKPD</span>
        <select class="select" bind:value={skpdId} onchange={muat}>
          <option value="">Semua SKPD</option>
          {#each skpdList as skpd (skpd.id)}<option value={skpd.id}>{skpd.kode} {skpd.singkatan}</option>{/each}
        </select>
      </label>
      <label class="field">
        <span class="field__label">Golongan atau pos</span>
        <select class="select" bind:value={kib} onchange={muat}>
          <option value="">Semua golongan dan pos</option>
          {#each Object.entries(KIB_REF) as [code, ref] (code)}<option value={code}>{code}: {ref.nama}</option>{/each}
          <option value="LAIN">Aset Lainnya</option>
          <option value="SEJARAH">Aset Bersejarah</option>
        </select>
      </label>
      <button class="btn" type="submit">Cari</button>
    </form>

    {#if loading}
      <div class="skeleton mt-16" style="height:120px" aria-busy="true"></div>
    {:else if error}
      <div class="note note--danger mt-16" role="alert">
        <div class="grow">{error}</div>
        <button type="button" class="btn" onclick={muat}>Coba lagi</button>
      </div>
    {:else if !hasil.length}
      <p class="mt-16">Tidak ada aset yang cocok. Ubah pencarian atau filter.</p>
    {:else}
      <div class="row gap-8 row--wrap mt-16">
        <button type="button" class="btn" onclick={pilihSemua}>Pilih semua hasil ({hasil.length})</button>
        {#if total > BATAS}<span class="text-sm text-muted">Hanya {BATAS} dari {total} aset yang dimuat. Persempit filter.</span>{/if}
      </div>
      <ul class="hasil mt-16">
        {#each hasil as aset (aset.id)}
          <li>
            <label>
              <input type="checkbox" checked={dipilih.has(aset.id)} onchange={() => toggle(aset)} />
              <span><strong>{aset.nama}</strong><span class="text-xs text-muted mono" title={aset.kodeRegister}>{aset.kodeLabel} · {registerRingkas(aset.kodeRegister)}</span></span>
            </label>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="card card__body mb-16">
    <div class="saring">
      <label class="field">
        <span class="field__label">Ukuran stiker</span>
        <select class="select" bind:value={ukuran}>
          {#each Object.entries(UKURAN) as [key, u] (key)}<option value={key}>{u.label}</option>{/each}
        </select>
      </label>
      <button type="button" class="btn btn--primary" disabled={!terpilih.length} onclick={() => window.print()}>
        <Icon name="printer" size={15} /> Cetak {terpilih.length} label
      </button>
      {#if terpilih.length}<button type="button" class="btn" onclick={() => (terpilih = [])}>Kosongkan pilihan</button>{/if}
    </div>
    <p class="text-sm text-muted mt-8">Cetak pada kertas A4 dengan skala 100%.</p>
    {#if !logo}
      <p class="text-sm mt-8">Label memakai logo bawaan. <a href="#/pengaturan">Unggah logo instansi di Pengaturan</a> untuk menggantinya.</p>
    {/if}
    {#if alamatLokal}
      <p class="text-sm mt-8">
        QR saat ini mengarah ke {alamat}, yang tidak bisa dibuka dari ponsel. Isi VITE_PUBLIC_URL sebelum mencetak stiker sungguhan.
      </p>
    {/if}
  </section>
</div>

{#if terpilih.length}
  <div class="lembar-gulir">
    <ul class="lembar {ukuran}" style="--l:{UKURAN[ukuran].lebar}mm;--t:{UKURAN[ukuran].tinggi}mm" aria-label="Pratinjau label">
      {#each terpilih as aset (aset.id)}
        <li class="label">
          <div class="label__kepala">
            {#if logo}
              <img src={logo} alt="" onerror={() => (logo = null)} />
            {:else}
              <!-- Lambang bawaan, sama dengan kop Laporan BMD. -->
              <svg viewBox="14 2 36 58" aria-hidden="true">
                <path d="M32 4 L48 14 V34 C48 46 32 58 32 58 C32 58 16 46 16 34 V14 Z" fill="none" stroke="#000" stroke-width="2.5" />
                <path d="M32 10 L44 18 V32 C44 42 32 50 32 50 C32 50 20 42 20 32 V18 Z" fill="#f0f0f0" stroke="#000" />
                <circle cx="32" cy="24" r="5" fill="#000" />
                <path d="M26 34 H38 M28 38 H36 M30 42 H34" stroke="#000" stroke-width="2" />
              </svg>
            {/if}
            <span><strong>{instansi.nama}</strong><span>{aset.skpdNama}</span></span>
          </div>
          <div class="label__isi">
            <div class="label__teks">
              <strong class="label__nama">{aset.nama}</strong>
              <b class="label__kode">{aset.kodeLabel ?? '-'}</b>
              {#if aset.nibar === aset.kodeRegister}
                <span>NIBAR / No. Register</span><b>{aset.kodeRegister}</b>
              {:else}
                <span>NIBAR</span><b>{aset.nibar || '-'}</b>
                <span>No. Register</span><b>{aset.kodeRegister}</b>
              {/if}
            </div>
            <div class="label__qr" role="img" aria-label="QR menuju data {aset.nama}" data-url={tautan(aset)}>
              {@html qrSvg(tautan(aset))}
            </div>
          </div>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .saring { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; }
  .saring .field { flex: 1 1 180px; margin: 0; }
  .hasil { list-style: none; margin-bottom: 0; padding: 0; max-height: 280px; overflow-y: auto; }
  .hasil label { display: flex; gap: 12px; align-items: center; min-height: 44px; padding: 4px 0; cursor: pointer; }
  .hasil label > span { display: grid; min-width: 0; overflow-wrap: anywhere; }
  .lembar-gulir { overflow-x: auto; }
  .lembar { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, var(--l)); gap: 3mm; width: max-content; }
  .lembar.kecil { grid-template-columns: repeat(3, var(--l)); gap: 0 0; }
  /* Label selalu hitam di atas putih, termasuk pada tema gelap, sesuai hasil cetak. */
  .label {
    box-sizing: border-box; width: var(--l); height: var(--t); overflow: hidden; break-inside: avoid;
    display: flex; flex-direction: column; gap: 1.5mm; padding: 2.5mm;
    background: #fff; color: #000; border: 0.3mm solid #000;
    font-size: 8pt; line-height: 1.2;
  }
  .label__kepala { display: flex; align-items: center; gap: 2mm; border-bottom: 0.3mm solid #000; padding-bottom: 1mm; }
  .label__kepala :is(img, svg) { width: 8mm; height: 8mm; flex: none; object-fit: contain; }
  .label__kepala > span { display: grid; min-width: 0; }
  .label__kepala span span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .label__isi { display: flex; gap: 2mm; min-height: 0; flex: 1; }
  .label__teks { flex: 1; min-width: 0; display: flex; flex-direction: column; overflow-wrap: anywhere; }
  .label__nama { font-size: 9pt; margin-bottom: 1mm; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .label__kode { font-family: var(--mono, ui-monospace, monospace); font-size: 10pt; letter-spacing: 0.02em; margin-bottom: 1mm; }
  .kecil .label__kode { font-size: 7.5pt; margin-bottom: 0.5mm; }
  .label__qr { width: 28mm; height: 28mm; align-self: center; flex: none; }
  .label__qr :global(svg) { width: 100%; height: 100%; display: block; }
  .kecil .label { font-size: 6pt; gap: 1mm; padding: 1.5mm; border-width: 0.2mm; }
  .kecil .label__kepala :is(img, svg) { width: 5mm; height: 5mm; }
  .kecil .label__nama { font-size: 7pt; margin-bottom: 0.5mm; }
  .kecil .label__qr { width: 22mm; height: 22mm; }

  @media print {
    .layar { display: none; }
    .lembar-gulir { overflow: visible; }
    :global(.page) { padding: 0 !important; margin: 0 !important; }
    .label { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
  }
</style>

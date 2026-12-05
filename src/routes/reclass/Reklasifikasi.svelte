<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { router } from '$lib/router.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import {
    KODEFIKASI_LEVEL_LABEL,
    KODEFIKASI_LEVEL_ORDER,
    KOMPTABILITAS_LABEL,
    ROLE_LABEL,
    type Asset,
    type KodefikasiBarang,
    type Reklasifikasi,
    type ReklasifikasiSebab,
    type ReklasifikasiTujuan,
    type TutupBukuAksi,
  } from '$lib/types'
  import { SEBAB_REKLASIFIKASI, TUJUAN_LABEL, kibDariKode, pilihanDokumen, tujuanSah } from '$lib/reklasifikasi'
  import { aksiTutupBuku, pengajuanBerjalan } from '$lib/tutup-buku'
  import { formatDate, formatDateTime, formatRupiah } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import Icon from '$lib/components/Icon.svelte'

  let daftar = $state<Reklasifikasi[]>([])
  let kodeList = $state<KodefikasiBarang[]>([])
  let loading = $state(true)
  let error = $state('')
  let saving = $state(false)

  let formOpen = $state(false)
  let cari = $state('')
  let hasilCari = $state<Asset[] | null>(null)
  let aset = $state<Asset | null>(null)
  let sebab = $state<ReklasifikasiSebab | ''>('')
  let tujuan = $state<ReklasifikasiTujuan | ''>('')
  let kodeId = $state('')
  let dokJenis = $state('')
  let dokNomor = $state('')
  let dokTanggal = $state('')
  let pendukung = $state('')
  let keterangan = $state('')
  let galat = $state('')

  let terpilih = $state<Reklasifikasi | null>(null)
  let catatan = $state('')

  const STATUS: Record<Reklasifikasi['status'], { label: string; kelas: string }> = {
    DIAJUKAN: { label: 'Menunggu verifikasi', kelas: 'badge--outline' },
    DIVERIFIKASI: { label: 'Menunggu persetujuan', kelas: 'badge--brand' },
    SELESAI: { label: 'Selesai', kelas: 'badge--success' },
    DITOLAK: { label: 'Ditolak', kelas: 'badge--danger' },
  }
  const LABEL_AKSI: Record<TutupBukuAksi, string> = {
    AJUKAN: 'Diajukan', VERIFIKASI: 'Diverifikasi', SETUJUI: 'Disetujui', TOLAK: 'Ditolak',
  }
  const SEMUA_SEBAB = Object.keys(SEBAB_REKLASIFIKASI) as ReklasifikasiSebab[]

  const bolehAjukan = $derived(auth.hasRole('PENGURUS_BARANG', 'SUPER_ADMIN'))
  const sebabBerlaku = $derived(aset ? SEMUA_SEBAB.filter((s) => tujuanSah(aset!, s).length) : [])
  const tujuanBerlaku = $derived(aset && sebab ? tujuanSah(aset, sebab) : [])
  const kodeGroups = $derived(
    KODEFIKASI_LEVEL_ORDER.map((level) => ({
      label: KODEFIKASI_LEVEL_LABEL[level],
      options: kodeList.filter((k) => k.level === level && k.aktif && kibDariKode(k.kode) && k.id !== aset?.kodefikasiId),
    })).filter((g) => g.options.length),
  )
  const tindakan = $derived.by(() => {
    if (!terpilih || !pengajuanBerjalan(terpilih)) return []
    return aksiTutupBuku(auth.user, terpilih.skpdNama, terpilih)
  })

  /* Lampiran huruf F angka 2: reklasifikasi kurang pada pos asal, tambah pada pos tujuan. */
  const rekap = $derived.by(() => {
    const pos = new Map<string, { tambah: number; kurang: number }>()
    const baris = (nama: string) => {
      if (!pos.has(nama)) pos.set(nama, { tambah: 0, kurang: 0 })
      return pos.get(nama)!
    }
    for (const r of daftar) {
      if (r.status !== 'SELESAI' || r.sebelum.pos === r.sesudah.pos) continue
      baris(r.sebelum.pos).kurang += r.sebelum.nilaiPerolehan
      baris(r.sesudah.pos).tambah += r.sesudah.nilaiPerolehan
    }
    return [...pos.entries()].sort(([a], [b]) => a.localeCompare(b))
  })

  const pesan = (err: unknown) =>
    (err as { messageForUser?: string }).messageForUser ?? 'Permintaan gagal diproses.'

  const muat = async () => {
    loading = true
    error = ''
    try {
      const [list, kode] = await Promise.all([api.reklasifikasi.list(), api.kodefikasi.list({ size: 500 })])
      daftar = [...list]
      kodeList = kode.content
    } catch (err) {
      error = pesan(err)
    } finally {
      loading = false
    }
  }

  const pilihAset = (item: Asset | null) => {
    aset = item
    sebab = ''
    tujuan = ''
    kodeId = ''
    dokJenis = ''
    galat = ''
  }

  const bukaForm = () => {
    pilihAset(null)
    cari = ''
    hasilCari = null
    dokNomor = ''
    dokTanggal = ''
    pendukung = ''
    keterangan = ''
    formOpen = true
  }

  const cariAset = async (event: SubmitEvent) => {
    event.preventDefault()
    galat = ''
    try {
      const page = await api.assets.list({ q: cari.trim(), size: 8 })
      const milik = auth.hasRole('PENGURUS_BARANG') ? auth.user?.skpdNama : undefined
      hasilCari = page.content.filter((a) => !milik || a.skpdNama === milik)
    } catch (err) {
      galat = pesan(err)
    }
  }

  const pilihSebab = (value: ReklasifikasiSebab | '') => {
    sebab = value
    tujuan = value && aset ? tujuanSah(aset, value)[0] : ''
    kodeId = ''
    dokJenis = ''
  }

  const ajukan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!aset || !sebab || !tujuan || !dokJenis || !dokNomor.trim() || !dokTanggal || (tujuan === 'KODE_LAIN' && !kodeId)) {
      galat = 'Lengkapi semua isian bertanda *.'
      return
    }
    saving = true
    galat = ''
    try {
      await api.reklasifikasi.ajukan({
        assetId: aset.id,
        sebab,
        tujuan,
        kodefikasiId: kodeId || undefined,
        dokumen: { jenis: dokJenis, nomor: dokNomor, tanggal: dokTanggal },
        dokumenPendukung: pendukung,
        keterangan,
      })
      formOpen = false
      toast.success('Pengajuan reklasifikasi terkirim ke Admin BMD.')
      await muat()
    } catch (err) {
      galat = pesan(err)
    } finally {
      saving = false
    }
  }

  const buka = (item: Reklasifikasi) => {
    terpilih = item
    catatan = ''
    galat = ''
  }

  const tindak = async (aksi: TutupBukuAksi) => {
    if (!terpilih) return
    if (aksi === 'TOLAK' && !catatan.trim()) {
      galat = 'Isi alasan penolakan pada catatan.'
      return
    }
    saving = true
    galat = ''
    try {
      const hasil = await api.reklasifikasi.tindak(terpilih.id, aksi, catatan)
      toast.success(
        hasil.status === 'SELESAI' ? 'Disetujui. Data aset sudah direklasifikasi.'
          : hasil.status === 'DITOLAK' ? 'Pengajuan ditolak.'
          : 'Terverifikasi dan diteruskan ke Kepala SKPD.',
      )
      terpilih = null
      await muat()
    } catch (err) {
      galat = pesan(err)
    } finally {
      saving = false
    }
  }

  onMount(async () => {
    const asetId = router.query.aset
    await muat()
    if (!asetId || !bolehAjukan) return
    try {
      const item = await api.assets.get(String(asetId))
      bukaForm()
      pilihAset(item)
    } catch (err) {
      toast.error(pesan(err))
    }
  })
</script>

<PageHeader
  title="Reklasifikasi"
  subtitle="Perpindahan penggolongan dan kodefikasi barang, Permendagri 47/2021 Pasal 19 sampai 25"
  icon="sliders"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Reklasifikasi' }]}
/>

{#if bolehAjukan}
  <button type="button" class="btn btn--primary mb-16" onclick={bukaForm}>
    <Icon name="plus" size={15} /> Ajukan reklasifikasi
  </button>
{/if}

{#if loading}
  <div class="card card__body" aria-busy="true">
    <div class="skeleton" style="height:20px;width:40%"></div>
    <div class="skeleton mt-16" style="height:120px"></div>
  </div>
{:else if error}
  <div class="note note--danger" role="alert">
    <Icon name="alert" />
    <div class="grow">{error}</div>
    <button type="button" class="btn" onclick={muat}>Coba lagi</button>
  </div>
{:else if !daftar.length}
  <div class="empty card">
    <div class="empty__title">Belum ada pengajuan reklasifikasi</div>
    <div class="empty__desc">
      {bolehAjukan ? 'Ajukan dari tombol di atas atau dari halaman detail aset.' : 'Pengajuan dari Pengurus Barang akan muncul di sini.'}
    </div>
  </div>
{:else}
  <ul class="daftar">
    {#each daftar as item (item.id)}
      <li class="card card__body">
        <div class="grow">
          <div class="row gap-8 row--wrap">
            <strong>{item.assetNama}</strong>
            <span class="badge {STATUS[item.status].kelas}">{STATUS[item.status].label}</span>
          </div>
          <div class="text-sm text-muted">{item.nomor}, {item.skpdNama}, {SEBAB_REKLASIFIKASI[item.sebab].label}</div>
          <div class="text-sm">{item.sebelum.pos} ({item.sebelum.kodeBarang}) ke {item.sesudah.pos} ({item.sesudah.kodeBarang})</div>
        </div>
        <button type="button" class="btn" onclick={() => buka(item)}>
          {pengajuanBerjalan(item) && aksiTutupBuku(auth.user, item.skpdNama, item).length ? 'Tinjau' : 'Rincian'}
        </button>
      </li>
    {/each}
  </ul>

  {#if rekap.length}
    <section class="card mt-16">
      <div class="card__head"><h2 class="card__title">Rekap nilai reklasifikasi yang selesai</h2></div>
      <div class="card__body gulir">
        <table class="table">
          <thead><tr><th scope="col">Pos</th><th scope="col" class="text-right">Reklasifikasi tambah</th><th scope="col" class="text-right">Reklasifikasi kurang</th></tr></thead>
          <tbody>
            {#each rekap as [nama, nilai] (nama)}
              <tr><th scope="row">{nama}</th><td class="text-right">{formatRupiah(nilai.tambah)}</td><td class="text-right">{formatRupiah(nilai.kurang)}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {/if}
{/if}

<Modal open={formOpen} wide title="Ajukan reklasifikasi" subtitle="Formulir mengikuti Format II.F" onclose={() => (formOpen = false)}>
  {#if !aset}
    <form class="row gap-8" onsubmit={cariAset}>
      <input class="input grow" type="search" aria-label="Cari aset" placeholder="Nama atau kode register" bind:value={cari} />
      <button class="btn" type="submit">Cari aset</button>
    </form>
    {#if hasilCari && !hasilCari.length}
      <p class="mt-16">Aset tidak ditemukan.</p>
    {:else if hasilCari}
      <ul class="daftar mt-16">
        {#each hasilCari as item (item.id)}
          <li><button type="button" class="btn pilihan" onclick={() => pilihAset(item)}>{item.nama}, {item.kodeRegister}</button></li>
        {/each}
      </ul>
    {/if}
    {#if galat}<p class="field__error" role="alert">{galat}</p>{/if}
  {:else}
    <form id="form-reklas" class="isian" onsubmit={ajukan} novalidate>
      <dl class="rincian">
        <dt>Barang</dt><dd>{aset.nama}</dd>
        <dt>Kode register</dt><dd class="mono">{aset.kodeRegister}</dd>
        <dt>Kode barang awal</dt><dd class="mono">{aset.kodeRekening ?? aset.golongan} {aset.namaRekening ?? aset.jenis}</dd>
        <dt>Nilai perolehan</dt><dd>{formatRupiah(aset.nilaiPerolehan)}</dd>
        <dt>Nilai buku</dt><dd>{formatRupiah(aset.nilaiBuku)}</dd>
      </dl>
      <button type="button" class="btn" onclick={() => pilihAset(null)}>Ganti aset</button>

      {#if !sebabBerlaku.length}
        <p role="status">Aset ini tidak dapat direklasifikasi pada posisi atau status sekarang.</p>
      {:else}
        <label class="field">
          <span class="field__label">Penyebab reklasifikasi *</span>
          <select class="select" value={sebab} onchange={(e) => pilihSebab(e.currentTarget.value as ReklasifikasiSebab | '')}>
            <option value="">Pilih penyebab</option>
            {#each sebabBerlaku as s (s)}
              <option value={s}>{SEBAB_REKLASIFIKASI[s].label} ({SEBAB_REKLASIFIKASI[s].pasal})</option>
            {/each}
          </select>
        </label>
      {/if}

      {#if sebab}
        <label class="field">
          <span class="field__label">Reklasifikasi ke *</span>
          <select class="select" bind:value={tujuan} onchange={() => (kodeId = '')}>
            {#each tujuanBerlaku as t (t)}<option value={t}>{TUJUAN_LABEL[t]}</option>{/each}
          </select>
        </label>
        {#if tujuan === 'KODE_LAIN'}
          <label class="field">
            <span class="field__label">Kode barang tujuan *</span>
            <select class="select" bind:value={kodeId}>
              <option value="">Pilih kode barang</option>
              {#each kodeGroups as group (group.label)}
                <optgroup label={group.label}>
                  {#each group.options as k (k.id)}<option value={k.id}>{k.kode} {k.nama}</option>{/each}
                </optgroup>
              {/each}
            </select>
          </label>
        {:else if tujuan === 'BERSEJARAH'}
          <p class="note">Setelah disetujui, barang dicatat dalam jumlah tanpa nilai dan keluar dari neraca.</p>
        {:else if tujuan === 'KOMPTABILITAS'}
          <p class="note">
            Sekarang {KOMPTABILITAS_LABEL[aset.komptabilitas ?? 'INTRAKOMPTABEL']}. Setelah disetujui menjadi
            {KOMPTABILITAS_LABEL[aset.komptabilitas === 'EKSTRAKOMPTABEL' ? 'INTRAKOMPTABEL' : 'EKSTRAKOMPTABEL']}.
          </p>
        {/if}

        <label class="field">
          <span class="field__label">Dokumen sumber *</span>
          <select class="select" bind:value={dokJenis}>
            <option value="">Pilih jenis dokumen</option>
            {#each pilihanDokumen(sebab) as d (d)}<option value={d}>{d}</option>{/each}
          </select>
        </label>
        <label class="field">
          <span class="field__label">Nomor dokumen *</span>
          <input class="input" bind:value={dokNomor} />
        </label>
        <label class="field">
          <span class="field__label">Tanggal dokumen *</span>
          <input class="input" type="date" bind:value={dokTanggal} />
        </label>
        <label class="field">
          <span class="field__label">Dokumen pendukung lainnya</span>
          <input class="input" placeholder="Nama, nomor, tanggal" bind:value={pendukung} />
        </label>
        <label class="field">
          <span class="field__label">Keterangan</span>
          <textarea class="textarea" rows="3" bind:value={keterangan}></textarea>
        </label>
      {/if}
      {#if galat}<p class="field__error" role="alert">{galat}</p>{/if}
    </form>
  {/if}
  {#snippet footer()}
    <button type="button" class="btn" onclick={() => (formOpen = false)}>Batal</button>
    {#if aset && sebab}
      <button type="submit" form="form-reklas" class="btn btn--primary" disabled={saving}>{saving ? 'Mengirim...' : 'Kirim pengajuan'}</button>
    {/if}
  {/snippet}
</Modal>

<Modal open={Boolean(terpilih)} wide title={terpilih?.nomor ?? ''} subtitle={terpilih?.assetNama ?? ''} onclose={() => (terpilih = null)}>
  {#if terpilih}
    <div class="gulir">
      <table class="table">
        <thead><tr><th scope="col">Data</th><th scope="col">Sebelum</th><th scope="col">Sesudah</th></tr></thead>
        <tbody>
          <tr><th scope="row">Pos</th><td>{terpilih.sebelum.pos}</td><td>{terpilih.sesudah.pos}</td></tr>
          <tr><th scope="row">Kode barang</th><td>{terpilih.sebelum.kodeBarang}</td><td>{terpilih.sesudah.kodeBarang}</td></tr>
          <tr><th scope="row">Nama barang</th><td>{terpilih.sebelum.namaBarang}</td><td>{terpilih.sesudah.namaBarang}</td></tr>
          <tr><th scope="row">Komptabilitas</th>
            <td>{terpilih.sebelum.komptabilitas ? KOMPTABILITAS_LABEL[terpilih.sebelum.komptabilitas] : '-'}</td>
            <td>{terpilih.sesudah.komptabilitas ? KOMPTABILITAS_LABEL[terpilih.sesudah.komptabilitas] : '-'}</td></tr>
          <tr><th scope="row">Nilai perolehan</th><td>{formatRupiah(terpilih.sebelum.nilaiPerolehan)}</td><td>{formatRupiah(terpilih.sesudah.nilaiPerolehan)}</td></tr>
          <tr><th scope="row">Akumulasi penyusutan</th><td>{formatRupiah(terpilih.sebelum.akumulasiPenyusutan)}</td><td>{formatRupiah(terpilih.sesudah.akumulasiPenyusutan)}</td></tr>
          <tr><th scope="row">Nilai buku</th><td>{formatRupiah(terpilih.sebelum.nilaiBuku)}</td><td>{formatRupiah(terpilih.sesudah.nilaiBuku)}</td></tr>
        </tbody>
      </table>
    </div>
    <dl class="rincian mt-16">
      <dt>Penyebab</dt><dd>{SEBAB_REKLASIFIKASI[terpilih.sebab].label}</dd>
      <dt>NIBAR</dt><dd class="mono">{terpilih.nibar ?? '-'}</dd>
      <dt>Kode register</dt><dd class="mono">{terpilih.kodeRegister}</dd>
      <dt>Dokumen sumber</dt><dd>{terpilih.dokumen.jenis}, nomor {terpilih.dokumen.nomor}, {formatDate(terpilih.dokumen.tanggal)}</dd>
      <dt>Dokumen pendukung</dt><dd>{terpilih.dokumenPendukung ?? '-'}</dd>
      <dt>Keterangan</dt><dd>{terpilih.keterangan ?? '-'}</dd>
    </dl>
    <h3 class="card__title mt-16">Riwayat persetujuan</h3>
    <ol>
      {#each terpilih.riwayat as r (r.aksi)}
        <li>{LABEL_AKSI[r.aksi]}: {r.oleh} ({ROLE_LABEL[r.role]}), {formatDateTime(r.at)}{r.catatan ? `. ${r.catatan}` : ''}</li>
      {/each}
    </ol>
    {#if tindakan.length && tindakan[0] !== 'AJUKAN'}
      <label class="field mt-16">
        <span class="field__label">Catatan (wajib bila menolak)</span>
        <textarea class="textarea" rows="2" bind:value={catatan}></textarea>
      </label>
    {:else if pengajuanBerjalan(terpilih)}
      <p class="note mt-16">
        Menunggu {terpilih.status === 'DIAJUKAN' ? 'verifikasi Admin BMD' : 'persetujuan Kepala SKPD'}.
      </p>
    {/if}
    {#if galat}<p class="field__error" role="alert">{galat}</p>{/if}
  {/if}
  {#snippet footer()}
    <button type="button" class="btn" onclick={() => (terpilih = null)}>Tutup</button>
    {#if tindakan.includes('TOLAK')}
      <button type="button" class="btn btn--danger-soft" disabled={saving} onclick={() => tindak('TOLAK')}>Tolak</button>
      <button type="button" class="btn btn--primary" disabled={saving} onclick={() => tindak(tindakan[0])}>
        {tindakan[0] === 'VERIFIKASI' ? 'Verifikasi' : 'Setujui dan reklasifikasi'}
      </button>
    {/if}
  {/snippet}
</Modal>

<style>
  .daftar { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .daftar > li.card { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
  .daftar .grow { min-width: 220px; }
  .pilihan { width: 100%; justify-content: flex-start; text-align: left; white-space: normal; height: auto; min-height: 44px; }
  .isian { display: grid; gap: 12px; }
  .rincian { display: grid; grid-template-columns: minmax(110px, max-content) minmax(0, 1fr); gap: 4px 12px; margin: 0; }
  .rincian dt { color: var(--text-2); }
  .rincian dd { margin: 0; overflow-wrap: anywhere; }
  .gulir { overflow-x: auto; }
</style>

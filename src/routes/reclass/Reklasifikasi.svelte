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
    type MutasiBarang,
    type Reklasifikasi,
    type ReklasifikasiSebab,
    type ReklasifikasiTujuan,
    type PersetujuanAksi,
  } from '$lib/types'
  import { SEBAB_REKLASIFIKASI, TUJUAN_LABEL, kibDariKode, pilihanDokumen, tujuanSah } from '$lib/reklasifikasi'
  import { aksiPersetujuan, pengajuanBerjalan } from '$lib/persetujuan'
  import { formatDate, formatDateTime, formatRupiah } from '$lib/utils/format'
  import { tick } from 'svelte'
  import PilihAset from '$lib/components/PilihAset.svelte'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import Icon from '$lib/components/Icon.svelte'

  let daftar = $state<Reklasifikasi[]>([])
  let mutasiList = $state<MutasiBarang[]>([])
  let kodeList = $state<KodefikasiBarang[]>([])
  let loading = $state(true)
  let error = $state('')
  let saving = $state(false)

  let formOpen = $state(false)
  let skpdSendiriId = $state('')
  let siapCari = $state(false)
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
  type Kunci = 'aset' | 'sebab' | 'kode' | 'dokumen' | 'nomor' | 'tanggal'
  let errors = $state<Partial<Record<Kunci, string>>>({})

  const sekarang = new Date()
  const hariIni = new Date(sekarang.getTime() - sekarang.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

  let terpilih = $state<Reklasifikasi | null>(null)
  let catatan = $state('')

  const STATUS: Record<Reklasifikasi['status'], { label: string; kelas: string }> = {
    DIAJUKAN: { label: 'Menunggu verifikasi', kelas: 'badge--outline' },
    DIVERIFIKASI: { label: 'Menunggu persetujuan', kelas: 'badge--brand' },
    SELESAI: { label: 'Selesai', kelas: 'badge--success' },
    DITOLAK: { label: 'Ditolak', kelas: 'badge--danger' },
  }
  const LABEL_AKSI: Record<PersetujuanAksi, string> = {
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
  /* Alasan aset terpilih tidak bisa diajukan, ditampilkan sebelum pengguna mengisi form. */
  const halangan = $derived.by(() => {
    const a = aset
    if (!a) return ''
    if (auth.hasRole('PENGURUS_BARANG') && a.skpdNama !== auth.user?.skpdNama) return 'Aset ini milik SKPD lain.'
    const berjalan = daftar.find((r) => r.assetId === a.id && pengajuanBerjalan(r))
    if (berjalan) return `Aset ini masih punya pengajuan berjalan (${berjalan.nomor}).`
    const mutasi = mutasiList.find((m) => pengajuanBerjalan(m) && m.aset.some((x) => x.assetId === a.id))
    if (mutasi) return `Aset ini sedang dalam proses mutasi (${mutasi.nomor}).`
    if (!sebabBerlaku.length) return 'Aset ini tidak dapat direklasifikasi pada posisi atau status sekarang.'
    return ''
  })
  const tindakan = $derived.by(() => {
    if (!terpilih || !pengajuanBerjalan(terpilih)) return []
    return aksiPersetujuan(auth.user, terpilih.skpdNama, terpilih)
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
      const [list, kode, mutasi] = await Promise.all([api.reklasifikasi.list(), api.kodefikasi.list({ size: 500 }), api.mutasi.list()])
      mutasiList = mutasi
      daftar = [...list]
      kodeList = kode.content
    } catch (err) {
      error = pesan(err)
    } finally {
      loading = false
    }
  }

  const resetPilihan = () => {
    sebab = ''
    tujuan = ''
    kodeId = ''
    dokJenis = ''
    galat = ''
    errors = {}
  }

  // Pengurus Barang hanya mencari di SKPD-nya; disaring di server agar hasil tidak terpotong.
  const siapkanPencarian = async () => {
    if (!auth.hasRole('PENGURUS_BARANG')) {
      siapCari = true
      return
    }
    try {
      const skpd = await api.master.skpd()
      skpdSendiriId = skpd.find((x) => x.nama === auth.user?.skpdNama)?.id ?? ''
      siapCari = Boolean(skpdSendiriId)
    } catch (err) {
      galat = pesan(err)
    }
  }

  const bukaForm = () => {
    aset = null
    resetPilihan()
    dokNomor = ''
    dokTanggal = ''
    pendukung = ''
    keterangan = ''
    formOpen = true
    if (!siapCari) void siapkanPencarian()
  }

  const pilihSebab = (value: ReklasifikasiSebab | '') => {
    sebab = value
    tujuan = value && aset ? tujuanSah(aset, value)[0] : ''
    kodeId = ''
    dokJenis = ''
    errors = {}
  }

  const ajukan = async (event: SubmitEvent) => {
    event.preventDefault()
    galat = ''
    errors = {
      aset: !aset ? 'Pilih aset yang direklasifikasi.' : halangan || undefined,
      sebab: aset && !sebab ? 'Pilih penyebab.' : undefined,
      kode: tujuan === 'KODE_LAIN' && !kodeId ? 'Pilih kode barang tujuan.' : undefined,
      dokumen: sebab && !dokJenis ? 'Pilih jenis dokumen.' : undefined,
      nomor: sebab && !dokNomor.trim() ? 'Isi nomor dokumen.' : undefined,
      tanggal: sebab && !dokTanggal ? 'Isi tanggal dokumen.' : dokTanggal > hariIni ? 'Tanggal tidak boleh melewati hari ini.' : undefined,
    }
    const pertama = (Object.keys(errors) as Kunci[]).find((k) => errors[k])
    if (pertama || !aset || !sebab || !tujuan) {
      await tick()
      document.getElementById(pertama === 'aset' ? 'rk-aset-cari' : `rk-${pertama}`)?.focus()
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

  const tindak = async (aksi: PersetujuanAksi) => {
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
      aset = item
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
          {pengajuanBerjalan(item) && aksiPersetujuan(auth.user, item.skpdNama, item).length ? 'Tinjau' : 'Rincian'}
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
  <form id="form-reklas" class="form-bagian" onsubmit={ajukan} novalidate>
    <section>
      <h3>Aset <span class="req">*</span></h3>
      {#if siapCari || aset}
        <PilihAset id="rk-aset" bind:aset skpdId={skpdSendiriId} error={errors.aset} onpilih={resetPilihan} />
      {/if}
      {#if aset}
        <dl class="rincian">
          <dt>Kode barang sekarang</dt><dd>{aset.kodeRekening ?? aset.golongan} {aset.namaRekening ?? aset.jenis}</dd>
          <dt>Nilai perolehan</dt><dd>{formatRupiah(aset.nilaiPerolehan)}</dd>
          <dt>Nilai buku</dt><dd>{formatRupiah(aset.nilaiBuku)}</dd>
        </dl>
        {#if halangan}<div class="note note--warning" role="status"><Icon name="alert" /><div class="grow">{halangan}</div></div>{/if}
      {/if}
    </section>

    {#if aset && !halangan}
      <section>
        <h3>Penyebab dan tujuan</h3>
        <label class="field">
          <span class="field__label">Penyebab reklasifikasi <span class="req">*</span></span>
          <select id="rk-sebab" class="select" class:select--invalid={errors.sebab} value={sebab} onchange={(e) => pilihSebab(e.currentTarget.value as ReklasifikasiSebab | '')}>
            <option value="">Pilih penyebab</option>
            {#each sebabBerlaku as s (s)}
              <option value={s}>{SEBAB_REKLASIFIKASI[s].label} ({SEBAB_REKLASIFIKASI[s].pasal})</option>
            {/each}
          </select>
          {#if errors.sebab}<span class="field__error">{errors.sebab}</span>{/if}
        </label>

        {#if sebab}
          {#if tujuanBerlaku.length > 1}
            <fieldset class="pilihan-kartu">
              <legend class="field__label">Reklasifikasi ke</legend>
              <div>
                {#each tujuanBerlaku as t (t)}
                  <label class:aktif={tujuan === t}>
                    <input type="radio" name="rk-tujuan" value={t} bind:group={tujuan} onchange={() => (kodeId = '')} />
                    <span><strong>{TUJUAN_LABEL[t]}</strong></span>
                  </label>
                {/each}
              </div>
            </fieldset>
          {:else if tujuan}
            <p>Reklasifikasi ke: <strong>{TUJUAN_LABEL[tujuan]}</strong></p>
          {/if}
          {#if tujuan === 'KODE_LAIN'}
            <label class="field">
              <span class="field__label">Kode barang tujuan <span class="req">*</span></span>
              <select id="rk-kode" class="select" class:select--invalid={errors.kode} bind:value={kodeId}>
                <option value="">Pilih kode barang</option>
                {#each kodeGroups as group (group.label)}
                  <optgroup label={group.label}>
                    {#each group.options as k (k.id)}<option value={k.id}>{k.kode} {k.nama}</option>{/each}
                  </optgroup>
                {/each}
              </select>
              {#if errors.kode}<span class="field__error">{errors.kode}</span>{/if}
              <span class="field__hint">Bila golongan atau umur ekonomisnya berbeda, penyusutan mengikuti kode baru mulai bulan ini.</span>
            </label>
          {:else if tujuan === 'ASET_LAINNYA'}
            <p class="note">Setelah disetujui, barang keluar dari golongan KIB {aset.kib}, berstatus tidak digunakan, dan penyusutannya tetap berjalan.</p>
          {:else if tujuan === 'BERSEJARAH'}
            <p class="note">Setelah disetujui, barang dicatat dalam jumlah tanpa nilai dan keluar dari neraca.</p>
          {:else if tujuan === 'KOMPTABILITAS'}
            <p class="note">
              Sekarang {KOMPTABILITAS_LABEL[aset.komptabilitas ?? 'INTRAKOMPTABEL']}. Setelah disetujui menjadi
              {KOMPTABILITAS_LABEL[aset.komptabilitas === 'EKSTRAKOMPTABEL' ? 'INTRAKOMPTABEL' : 'EKSTRAKOMPTABEL']}.
            </p>
          {/if}
        {/if}
      </section>
    {/if}

    {#if aset && !halangan && sebab}
      <section>
        <h3>Dokumen sumber</h3>
        <label class="field">
          <span class="field__label">Jenis dokumen <span class="req">*</span></span>
          <select id="rk-dokumen" class="select" class:select--invalid={errors.dokumen} bind:value={dokJenis}>
            <option value="">Pilih jenis dokumen</option>
            {#each pilihanDokumen(sebab) as d (d)}<option value={d}>{d}</option>{/each}
          </select>
          {#if errors.dokumen}<span class="field__error">{errors.dokumen}</span>{/if}
        </label>
        <div class="kolom">
          <label class="field">
            <span class="field__label">Nomor dokumen <span class="req">*</span></span>
            <input id="rk-nomor" class="input" class:input--invalid={errors.nomor} bind:value={dokNomor} />
            {#if errors.nomor}<span class="field__error">{errors.nomor}</span>{/if}
          </label>
          <label class="field">
            <span class="field__label">Tanggal dokumen <span class="req">*</span></span>
            <input id="rk-tanggal" class="input" class:input--invalid={errors.tanggal} type="date" max={hariIni} bind:value={dokTanggal} />
            {#if errors.tanggal}<span class="field__error">{errors.tanggal}</span>{/if}
          </label>
        </div>
        <label class="field">
          <span class="field__label">Dokumen pendukung lainnya</span>
          <input class="input" placeholder="Nama, nomor, tanggal" bind:value={pendukung} />
        </label>
        <label class="field">
          <span class="field__label">Keterangan</span>
          <textarea class="textarea" rows="3" bind:value={keterangan}></textarea>
        </label>
      </section>
    {/if}

    {#if galat}<div class="note note--danger" role="alert"><Icon name="alert" /><div class="grow">{galat}</div></div>{/if}
  </form>
  {#snippet footer()}
    <button type="button" class="btn" onclick={() => (formOpen = false)}>Batal</button>
    <button type="submit" form="form-reklas" class="btn btn--primary" disabled={saving || Boolean(halangan)}>{saving ? 'Mengirim…' : 'Kirim pengajuan'}</button>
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
  .kolom { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
  .rincian { display: grid; grid-template-columns: minmax(110px, max-content) minmax(0, 1fr); gap: 4px 12px; margin: 0; }
  .rincian dt { color: var(--text-2); }
  .rincian dd { margin: 0; overflow-wrap: anywhere; }
  .gulir { overflow-x: auto; }
</style>

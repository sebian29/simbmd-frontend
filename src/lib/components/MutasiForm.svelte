<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { Asset, Location, MutasiJenis, Skpd } from '$lib/types'
  import { alasanTolakMutasi } from '$lib/mutasi'
  import { formatRupiah } from '$lib/utils/format'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  import PilihAset from './PilihAset.svelte'

  let { asetAwal = null, onclose, onsaved }: { asetAwal?: Asset | null; onclose: () => void; onsaved: () => void } = $props()

  const JENIS: { value: MutasiJenis; label: string; ket: string }[] = [
    { value: 'ANTAR_SKPD', label: 'Antar SKPD', ket: 'Status penggunaan pindah ke SKPD lain, perlu BAST dan persetujuan' },
    { value: 'INTERNAL', label: 'Dalam SKPD', ket: 'Pindah lokasi atau ruangan, langsung berlaku' },
  ]

  const sekarang = new Date()
  const hariIni = new Date(sekarang.getTime() - sekarang.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

  // Peran ini hanya boleh memindahkan aset SKPD-nya sendiri.
  const skpdSendiri = auth.hasRole('PENGURUS_BARANG') ? (auth.user?.skpdNama ?? '') : ''

  let skpdList = $state<Skpd[]>([])
  let lokasiList = $state<Location[]>([])
  let siap = $state(false)
  let muatGagal = $state(false)

  let jenis = $state<MutasiJenis>('ANTAR_SKPD')
  let daftar = $state<Asset[]>([])
  let cariAset = $state<Asset | null>(null)
  let skpdId = $state('')
  let lokasiId = $state('')
  let ruangan = $state('')
  let penanggungJawab = $state('')
  let tanggal = $state(hariIni)
  let dokumenNomor = $state('')
  let alasan = $state('')

  type Kunci = 'aset' | 'skpd' | 'lokasi' | 'tanggal' | 'dokumen' | 'alasan'
  let errors = $state<Partial<Record<Kunci, string>>>({})
  let galatSimpan = $state('')
  let saving = $state(false)

  const skpdSendiriId = $derived(skpdList.find((s) => s.nama === skpdSendiri)?.id ?? '')
  const asal = $derived(daftar[0])
  const tujuanNama = $derived(
    jenis === 'INTERNAL' ? asal?.skpdNama : skpdList.find((s) => s.id === skpdId)?.nama,
  )
  const lokasiTujuan = $derived(lokasiList.filter((l) => l.skpdNama === tujuanNama))
  const totalNilai = $derived(daftar.reduce((t, a) => t + a.nilaiPerolehan, 0))

  const muat = async () => {
    muatGagal = false
    try {
      const [skpd, lokasi] = await Promise.all([api.master.skpd(), api.master.locations()])
      skpdList = skpd
      lokasiList = lokasi
      siap = true
    } catch {
      muatGagal = true
    }
  }

  onMount(() => {
    void muat()
    if (asetAwal) tambah(asetAwal)
  })

  const tambah = (a: Asset) => {
    cariAset = null
    errors.aset = undefined
    if (skpdSendiri && a.skpdNama !== skpdSendiri) errors.aset = `${a.nama} milik SKPD lain.`
    else if (daftar.some((d) => d.id === a.id)) errors.aset = `${a.nama} sudah ada di daftar.`
    else if (daftar.length && a.skpdId !== daftar[0].skpdId) errors.aset = 'Satu dokumen mutasi hanya untuk satu SKPD asal.'
    else if (alasanTolakMutasi(a, jenis)) errors.aset = `${a.nama}: ${alasanTolakMutasi(a, jenis)}`
    else daftar.push(a)
    if (a.skpdId === skpdId) skpdId = ''
  }

  const pilihJenis = () => {
    skpdId = ''
    lokasiId = ''
    errors = {}
  }

  const tutup = () => {
    if (!saving) onclose()
  }

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving) return
    galatSimpan = ''
    const antar = jenis === 'ANTAR_SKPD'
    const sama = !antar && daftar.every((a) => a.lokasiId === lokasiId && (a.ruangan ?? '') === ruangan.trim())
    errors = {
      aset: daftar.length ? undefined : 'Pilih minimal satu aset.',
      skpd: antar && !skpdId ? 'Pilih SKPD penerima.' : undefined,
      lokasi: !lokasiId ? 'Pilih lokasi tujuan.' : sama && daftar.length ? 'Lokasi dan ruangan sama dengan tempat sekarang.' : undefined,
      tanggal: !tanggal ? 'Isi tanggal.' : tanggal > hariIni ? 'Tanggal tidak boleh melewati hari ini.' : undefined,
      dokumen: antar && !dokumenNomor.trim() ? 'Isi nomor BAST.' : undefined,
      alasan: alasan.trim() ? undefined : 'Isi alasan mutasi.',
    }
    const pertama = (Object.keys(errors) as Kunci[]).find((k) => errors[k])
    if (pertama) {
      await tick()
      document.getElementById(pertama === 'aset' ? 'mts-aset-cari' : `mts-${pertama}`)?.focus()
      return
    }

    saving = true
    try {
      await api.mutasi.ajukan({
        jenis,
        assetIds: daftar.map((a) => a.id),
        skpdId: antar ? skpdId : undefined,
        lokasiId,
        ruangan,
        penanggungJawab,
        tanggal,
        dokumenNomor,
        alasan,
      })
      toast.success(antar ? 'Mutasi diajukan ke Admin BMD.' : 'Mutasi dicatat dan data aset sudah dipindahkan.')
      onsaved()
    } catch (err) {
      galatSimpan = (err as { messageForUser?: string }).messageForUser ?? 'Mutasi gagal disimpan.'
    } finally {
      saving = false
    }
  }
</script>

<Modal open wide title="Catat mutasi barang" subtitle="Perpindahan antar SKPD atau antar ruangan" onclose={tutup}>
  {#if muatGagal}
    <div class="note note--danger" role="alert">
      <Icon name="alert" /><div class="grow">Daftar SKPD dan lokasi gagal dimuat.</div>
      <button type="button" class="btn btn--sm" onclick={muat}>Coba lagi</button>
    </div>
  {:else if !siap}
    <div class="skeleton" style="height:160px" aria-busy="true"></div>
  {:else}
    <form id="form-mutasi" class="form-bagian" onsubmit={simpan} novalidate>
      <section>
        <fieldset class="pilihan-kartu">
          <legend><h3>Jenis mutasi</h3></legend>
          <div>
            {#each JENIS as j (j.value)}
              <label class:aktif={jenis === j.value}>
                <input type="radio" name="mts-jenis" value={j.value} bind:group={jenis} onchange={pilihJenis} />
                <span><strong>{j.label}</strong><small>{j.ket}</small></span>
              </label>
            {/each}
          </div>
        </fieldset>
      </section>

      <section>
        <h3>Barang yang dipindahkan <span class="req">*</span></h3>
        {#if daftar.length}
          <ul class="terpilih">
            {#each daftar as a (a.id)}
              <li>
                <span class="grow">
                  <strong>{a.nama}</strong>
                  <span class="text-xs text-muted">
                    {a.kodeRegister} · {a.lokasiNama}{a.ruangan ? `, ${a.ruangan}` : ''} · {formatRupiah(a.nilaiPerolehan)}
                  </span>
                </span>
                <button type="button" class="btn btn--sm" aria-label={`Keluarkan ${a.nama}`} onclick={() => (daftar = daftar.filter((d) => d.id !== a.id))}>
                  Keluarkan
                </button>
              </li>
            {/each}
          </ul>
          <p class="text-sm text-muted">
            {daftar.length} barang dari {asal.skpdNama}, total nilai perolehan {formatRupiah(totalNilai)}.
          </p>
        {/if}
        <PilihAset id="mts-aset" bind:aset={cariAset} skpdId={asal?.skpdId ?? skpdSendiriId} error={errors.aset} onpilih={tambah} />
      </section>

      <section>
        <h3>Tujuan</h3>
        <div class="kolom">
          {#if jenis === 'ANTAR_SKPD'}
            <label class="field">
              <span class="field__label">SKPD penerima <span class="req">*</span></span>
              <select id="mts-skpd" class="select" class:select--invalid={errors.skpd} bind:value={skpdId} onchange={() => (lokasiId = '')}>
                <option value="">Pilih SKPD</option>
                {#each skpdList.filter((s) => s.aktif && s.id !== asal?.skpdId) as s (s.id)}
                  <option value={s.id}>{s.kode} {s.nama}</option>
                {/each}
              </select>
              {#if errors.skpd}<span class="field__error">{errors.skpd}</span>{/if}
            </label>
          {/if}
          <label class="field">
            <span class="field__label">Lokasi <span class="req">*</span></span>
            <select id="mts-lokasi" class="select" class:select--invalid={errors.lokasi} bind:value={lokasiId} disabled={!tujuanNama}>
              <option value="">{tujuanNama ? 'Pilih lokasi' : jenis === 'INTERNAL' ? 'Pilih barang dulu' : 'Pilih SKPD dulu'}</option>
              {#each lokasiTujuan as l (l.id)}<option value={l.id}>{l.nama}</option>{/each}
            </select>
            {#if errors.lokasi}<span class="field__error">{errors.lokasi}</span>{/if}
          </label>
          <label class="field">
            <span class="field__label">Ruangan</span>
            <input class="input" placeholder="mis. Ruang 201" bind:value={ruangan} />
          </label>
          <label class="field">
            <span class="field__label">Penanggung jawab</span>
            <input class="input" bind:value={penanggungJawab} />
          </label>
        </div>
      </section>

      <section>
        <h3>Dokumen</h3>
        <div class="kolom">
          <label class="field">
            <span class="field__label">{jenis === 'ANTAR_SKPD' ? 'Nomor BAST' : 'Nomor dokumen'} {#if jenis === 'ANTAR_SKPD'}<span class="req">*</span>{/if}</span>
            <input id="mts-dokumen" class="input" class:input--invalid={errors.dokumen} bind:value={dokumenNomor} />
            {#if errors.dokumen}<span class="field__error">{errors.dokumen}</span>{/if}
          </label>
          <label class="field">
            <span class="field__label">{jenis === 'ANTAR_SKPD' ? 'Tanggal serah terima' : 'Tanggal pindah'} <span class="req">*</span></span>
            <input id="mts-tanggal" class="input" class:input--invalid={errors.tanggal} type="date" max={hariIni} bind:value={tanggal} />
            {#if errors.tanggal}<span class="field__error">{errors.tanggal}</span>{/if}
          </label>
        </div>
        <label class="field">
          <span class="field__label">Alasan mutasi <span class="req">*</span></span>
          <textarea id="mts-alasan" class="textarea" class:textarea--invalid={errors.alasan} rows="3" bind:value={alasan}></textarea>
          {#if errors.alasan}<span class="field__error">{errors.alasan}</span>{/if}
        </label>
      </section>

      {#if galatSimpan}<div class="note note--danger" role="alert"><Icon name="alert" /><div class="grow">{galatSimpan}</div></div>{/if}
    </form>
  {/if}
  {#snippet footer()}
    <button type="button" class="btn" onclick={tutup} disabled={saving}>Batal</button>
    <button type="submit" form="form-mutasi" class="btn btn--primary" disabled={saving || !siap}>
      {saving ? 'Menyimpan…' : jenis === 'ANTAR_SKPD' ? 'Ajukan mutasi' : 'Simpan mutasi'}
    </button>
  {/snippet}
</Modal>

<style>
  .kolom { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
  .terpilih { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .terpilih li { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 8px 12px; }
  .terpilih li + li { border-top: 1px solid var(--border); }
  .terpilih .grow { display: flex; flex-direction: column; min-width: 200px; overflow-wrap: anywhere; }
  fieldset legend h3 { display: inline; }
</style>

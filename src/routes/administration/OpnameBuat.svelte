<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { terikatSkpd } from '$lib/opname'
  import type { OpnameDetail, RoomInventory, Skpd } from '$lib/types'
  import { formatNumber, formatRupiah } from '$lib/utils/format'
  import Modal from '$lib/components/Modal.svelte'

  let { open, onclose, ondibuat }: { open: boolean; onclose: () => void; ondibuat: (sesi: OpnameDetail) => void } = $props()

  const PERIODE = ['Semester I', 'Semester II', 'Tahunan']
  const sekarang = new Date()
  const tahunIni = sekarang.getFullYear()
  const hariIni = sekarang.toISOString().slice(0, 10)

  let daftarSkpd = $state<Skpd[]>([])
  let ruang = $state<RoomInventory[]>([])
  let memuatRuang = $state(false)
  let skpdId = $state('')
  let jenisPeriode = $state(sekarang.getMonth() < 6 ? PERIODE[0] : PERIODE[1])
  let tahun = $state(tahunIni)
  let cakupan = $state<'SKPD' | 'RUANGAN'>('SKPD')
  let lokasiId = $state('')
  let ruangId = $state('')
  let deadline = $state(new Date(sekarang.getTime() + 30 * 86_400_000).toISOString().slice(0, 10))
  let menyimpan = $state(false)
  let galat = $state('')

  const terikat = $derived(terikatSkpd(auth.user?.role))
  const pilihanSkpd = $derived(terikat ? daftarSkpd.filter((s) => s.nama === auth.user?.skpdNama) : daftarSkpd)
  const lokasiDari = (r: RoomInventory) => r.id.split('|')[1]
  const pilihanLokasi = $derived([...new Map(ruang.map((r) => [lokasiDari(r), r.lokasiNama]))].sort((a, b) => a[1].localeCompare(b[1], 'id')))
  const pilihanRuang = $derived(ruang.filter((r) => lokasiDari(r) === lokasiId).sort((a, b) => a.ruangan.localeCompare(b.ruangan, 'id')))
  const terpilih = $derived(ruang.find((r) => r.id === ruangId))
  const sasaran = $derived(cakupan === 'SKPD' ? ruang : terpilih ? [terpilih] : [])
  const jumlahBarang = $derived(sasaran.reduce((t, r) => t + r.jumlahItem, 0))
  const nilaiBarang = $derived(sasaran.reduce((t, r) => t + r.nilai, 0))

  let permintaan = 0
  const muatRuang = async (id: string) => {
    const nomor = ++permintaan
    ruang = []
    lokasiId = ruangId = ''
    if (!id) return
    memuatRuang = true
    try {
      const hasil = await api.inventory.rooms({ skpdId: id, size: 1000 })
      if (nomor === permintaan) ruang = hasil.content
    } catch {
      if (nomor === permintaan) galat = 'Daftar ruangan gagal dimuat.'
    } finally {
      if (nomor === permintaan) memuatRuang = false
    }
  }

  onMount(async () => {
    try {
      daftarSkpd = await api.master.skpd()
      if (terikat) {
        skpdId = daftarSkpd.find((s) => s.nama === auth.user?.skpdNama)?.id ?? ''
        await muatRuang(skpdId)
      }
    } catch {
      galat = 'Daftar SKPD gagal dimuat.'
    }
  })

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (menyimpan) return
    galat = ''
    if (!skpdId) return void (galat = 'SKPD wajib dipilih.')
    if (cakupan === 'RUANGAN' && !terpilih) return void (galat = 'Pilih lokasi dan ruangan yang akan diperiksa.')
    if (!deadline || deadline < hariIni) return void (galat = 'Tenggat wajib diisi dan tidak boleh sebelum hari ini.')
    menyimpan = true
    try {
      ondibuat(
        await api.inventory.buatOpname({
          periode: `${jenisPeriode} ${tahun}`,
          skpdId,
          ruangan: cakupan === 'RUANGAN' ? terpilih?.ruangan : undefined,
          lokasiId: cakupan === 'RUANGAN' ? lokasiId : undefined,
          deadline,
        }),
      )
    } catch (err) {
      galat = (err as { messageForUser?: string }).messageForUser ?? 'Sesi opname gagal dibuat.'
    } finally {
      menyimpan = false
    }
  }
</script>

<Modal {open} title="Buat sesi opname" subtitle="Daftar barang diambil dari pembukuan saat sesi dibuat" {onclose}>
  <form id="form-opname" class="form-grid" onsubmit={simpan} novalidate>
    <div class="field span-2">
      <label class="field__label" for="opn-skpd">SKPD <span class="req">*</span></label>
      <select id="opn-skpd" class="select" bind:value={skpdId} disabled={terikat} onchange={() => muatRuang(skpdId)}>
        <option value="">Pilih SKPD</option>
        {#each pilihanSkpd as s (s.id)}<option value={s.id}>{s.kode} {s.nama}</option>{/each}
      </select>
      {#if terikat}<span class="field__hint">Akun Anda hanya dapat membuat opname untuk SKPD sendiri.</span>{/if}
    </div>

    <div class="field">
      <label class="field__label" for="opn-periode">Periode <span class="req">*</span></label>
      <select id="opn-periode" class="select" bind:value={jenisPeriode}>
        {#each PERIODE as p (p)}<option value={p}>{p}</option>{/each}
      </select>
    </div>
    <div class="field">
      <label class="field__label" for="opn-tahun">Tahun <span class="req">*</span></label>
      <select id="opn-tahun" class="select" bind:value={tahun}>
        {#each [tahunIni - 1, tahunIni, tahunIni + 1] as t (t)}<option value={t}>{t}</option>{/each}
      </select>
    </div>

    <fieldset class="field span-2 cakupan">
      <legend class="field__label">Cakupan pemeriksaan</legend>
      <label><input type="radio" bind:group={cakupan} value="SKPD" /> Seluruh barang SKPD</label>
      <label><input type="radio" bind:group={cakupan} value="RUANGAN" /> Satu ruangan</label>
    </fieldset>

    {#if cakupan === 'RUANGAN'}
      <div class="field">
        <label class="field__label" for="opn-lokasi">Lokasi <span class="req">*</span></label>
        <select id="opn-lokasi" class="select" bind:value={lokasiId} disabled={!pilihanLokasi.length} onchange={() => (ruangId = '')}>
          <option value="">{skpdId ? 'Pilih lokasi' : 'Pilih SKPD dulu'}</option>
          {#each pilihanLokasi as [id, nama] (id)}<option value={id}>{nama}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="opn-ruang">Ruangan <span class="req">*</span></label>
        <select id="opn-ruang" class="select" bind:value={ruangId} disabled={!lokasiId}>
          <option value="">{lokasiId ? 'Pilih ruangan' : 'Pilih lokasi dulu'}</option>
          {#each pilihanRuang as r (r.id)}<option value={r.id}>{r.ruangan} ({formatNumber(r.jumlahItem)} barang)</option>{/each}
        </select>
      </div>
    {/if}

    <div class="field span-2">
      <label class="field__label" for="opn-tenggat">Tenggat <span class="req">*</span></label>
      <input id="opn-tenggat" class="input" type="date" min={hariIni} bind:value={deadline} />
    </div>

    <p class="note span-2" role="status">
      {#if !skpdId}
        Pilih SKPD untuk melihat jumlah barang yang akan diperiksa.
      {:else if memuatRuang}
        Menghitung barang…
      {:else if jumlahBarang}
        <span><strong>{formatNumber(jumlahBarang)} barang</strong> akan diperiksa, nilai buku {formatRupiah(nilaiBarang)}.</span>
      {:else if cakupan === 'RUANGAN' && !terpilih}
        Pilih ruangan untuk melihat jumlah barangnya.
      {:else}
        Belum ada barang tercatat dalam cakupan ini.
      {/if}
    </p>

    {#if galat}<p class="field__error span-2" role="alert">{galat}</p>{/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={onclose} disabled={menyimpan}>Batal</button>
    <button class="btn btn--primary" type="submit" form="form-opname" disabled={menyimpan || memuatRuang}>
      {menyimpan ? 'Membuat…' : 'Buat sesi'}
    </button>
  {/snippet}
</Modal>

<style>
  .cakupan { flex-direction: row; flex-wrap: wrap; gap: 8px 20px; border: 0; margin: 0; padding: 0; }
  .cakupan legend { margin-bottom: 6px; padding: 0; }
  .cakupan label { display: inline-flex; align-items: center; gap: 8px; min-height: 32px; cursor: pointer; }
  .note { margin: 0; }
</style>

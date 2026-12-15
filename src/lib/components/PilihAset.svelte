<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { onDestroy, tick, untrack } from 'svelte'
  import { api } from '$lib/api'
  import { KIB_REF, type Asset } from '$lib/types'
  import { formatNumber } from '$lib/utils/format'
  import Icon from './Icon.svelte'
  import KibBadge from './KibBadge.svelte'

  let {
    id,
    aset = $bindable(null),
    skpdId = '',
    halangan = (a: Asset) => (a.status === 'DIHAPUSKAN' || a.status === 'DIMUSNAHKAN' ? 'sudah dihapus dari daftar barang' : null),
    error,
    onpilih,
  }: {
    /** Awalan id elemen; kotak cari memakai `${id}-cari`. */
    id: string
    aset?: Asset | null
    /** Batasi pencarian ke satu SKPD. */
    skpdId?: string
    /** Alasan barang tidak bisa dipilih. */
    halangan?: (aset: Asset) => string | null
    error?: string
    onpilih?: (aset: Asset) => void
  } = $props()

  let cari = $state('')
  let hasil = $state<Asset[]>([])
  let jumlahCocok = $state(0)
  let mencari = $state(true)
  let cariGagal = $state(false)

  let urutan = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const muat = async () => {
    const nomor = ++urutan
    mencari = true
    cariGagal = false
    try {
      const res = await api.assets.list({ q: cari.trim(), size: 6, ...(skpdId && { skpdId }) })
      if (nomor !== urutan) return
      hasil = res.content
      jumlahCocok = res.page.totalElements
    } catch {
      if (nomor !== urutan) return
      hasil = []
      cariGagal = true
    } finally {
      if (nomor === urutan) mencari = false
    }
  }

  $effect(() => {
    void skpdId
    untrack(muat)
  })

  const onCari = () => {
    clearTimeout(timer)
    timer = setTimeout(muat, 250)
  }

  onDestroy(() => clearTimeout(timer))

  const pilih = async (a: Asset) => {
    aset = a
    onpilih?.(a)
    await tick()
    document.getElementById(`${id}-ganti`)?.focus()
  }

  const ganti = async () => {
    aset = null
    await tick()
    document.getElementById(`${id}-cari`)?.focus()
  }

  const KONDISI: Record<Asset['kondisi'], string> = { BAIK: 'Baik', RUSAK_RINGAN: 'Rusak ringan', RUSAK_BERAT: 'Rusak berat' }
</script>

<div class="pilih-aset">
  {#if aset}
    <div class="terpilih">
      <div class="terpilih__atas">
        <KibBadge kib={aset.kib} />
        <div class="grow">
          <div class="terpilih__nama">{aset.nama}</div>
          <div class="text-xs text-muted mono" title={aset.kodeRegister}>{registerRingkas(aset.kodeRegister)}</div>
        </div>
        <button type="button" id={`${id}-ganti`} class="btn btn--sm" onclick={ganti}>Ganti aset</button>
      </div>
      <dl class="rincian">
        <div><dt>SKPD</dt><dd>{aset.skpdNama}</dd></div>
        <div><dt>Lokasi</dt><dd>{aset.lokasiNama}</dd></div>
        <div><dt>Golongan</dt><dd>KIB {aset.kib}, {KIB_REF[aset.kib].nama}</dd></div>
        <div><dt>Kondisi</dt><dd>{KONDISI[aset.kondisi]}</dd></div>
      </dl>
    </div>
  {:else}
    <div class="input-group">
      <Icon name="search" />
      <input
        id={`${id}-cari`}
        class="input"
        class:input--invalid={error}
        type="search"
        placeholder="Cari nama, kode label, register, atau NIBAR"
        aria-label="Cari aset"
        aria-describedby={error ? `${id}-galat` : undefined}
        bind:value={cari}
        oninput={onCari}
        onkeydown={(e) => { if (e.key === 'Enter') e.preventDefault() }}
      />
    </div>
    {#if error}<span id={`${id}-galat`} class="field__error">{error}</span>{/if}

    {#if cariGagal}
      <div class="note note--danger">
        <Icon name="alert" /><div class="grow">Daftar aset gagal dimuat.</div>
        <button type="button" class="btn btn--sm" onclick={muat}>Coba lagi</button>
      </div>
    {:else}
      <ul class="hasil" aria-busy={mencari} aria-label="Hasil pencarian aset">
        {#each hasil as a (a.id)}
          <li>
            <button type="button" class="hasil__item" disabled={!!halangan(a)} onclick={() => pilih(a)}>
              <KibBadge kib={a.kib} />
              <span class="grow">
                <span class="hasil__nama">{a.nama}</span>
                <span class="text-xs text-muted">
                  {a.kodeRegister} · {a.skpdNama}{halangan(a) ? ` · ${halangan(a)}` : ''}
                </span>
              </span>
            </button>
          </li>
        {:else}
          <li class="hasil__kosong">{mencari ? 'Mencari…' : 'Tidak ada aset yang cocok.'}</li>
        {/each}
      </ul>
      {#if jumlahCocok > hasil.length && !mencari}
        <span class="field__hint">
          Menampilkan {hasil.length} dari {formatNumber(jumlahCocok)} aset. Ketik lebih spesifik untuk mempersempit.
        </span>
      {/if}
    {/if}
  {/if}
</div>

<style>
  .pilih-aset { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
  .hasil { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .hasil li + li { border-top: 1px solid var(--border); }
  .hasil__item {
    display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 8px 12px;
    background: none; border: 0; text-align: left; color: var(--text); cursor: pointer;
  }
  .hasil__item:hover:not(:disabled) { background: var(--brand-soft); }
  .hasil__item:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
  .hasil__item:disabled { opacity: 0.6; cursor: not-allowed; }
  .hasil__item .grow { display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
  .hasil__nama { font-size: 13px; font-weight: 600; }
  .hasil__kosong { padding: 12px; font-size: 12.5px; color: var(--muted); }

  .terpilih { border: 1px solid var(--brand); border-radius: var(--radius-sm); padding: 12px; }
  .terpilih__atas { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .terpilih__nama { font-weight: 650; overflow-wrap: anywhere; }
  .rincian { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px 16px; margin: 12px 0 0; }
  .rincian dt { font-size: 11.5px; color: var(--muted); }
  .rincian dd { margin: 0; font-size: 13px; }
</style>

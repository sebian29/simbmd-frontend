<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { toast } from '$lib/stores/toast.svelte'
  import { galatPengadaan } from '$lib/pengajuan'
  import type { Procurement, ProcurementCreate, RkbmdTersedia } from '$lib/types'
  import { formatNumber, formatRupiah } from '$lib/utils/format'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  import CurrencyInput from './CurrencyInput.svelte'

  let { onclose, onsaved }: { onclose: () => void; onsaved: () => void } = $props()

  const METODE: Record<Procurement['metode'], string> = {
    E_PURCHASING: 'E-Purchasing',
    PENGADAAN_LANGSUNG: 'Pengadaan Langsung',
    PENUNJUKAN_LANGSUNG: 'Penunjukan Langsung',
    TENDER: 'Tender',
    SWAKELOLA: 'Swakelola',
  }

  let daftar = $state<RkbmdTersedia[] | null>(null)
  let galatMuat = $state('')
  let cari = $state('')
  let isi = $state<ProcurementCreate>({
    rkbmdId: '', paket: '', metode: 'E_PURCHASING', penyedia: '', jumlah: 1, nilaiKontrak: 0, mulai: '', selesai: '',
  })
  let galat = $state<Partial<Record<keyof ProcurementCreate, string>>>({})
  let galatSimpan = $state('')
  let menyimpan = $state(false)

  const terpilih = $derived(daftar?.find((r) => r.id === isi.rkbmdId))
  const cocok = $derived.by(() => {
    const teks = cari.trim().toLowerCase()
    return (daftar ?? []).filter((r) => !teks || [r.nomor, r.namaBarang, r.skpdNama].some((v) => v.toLowerCase().includes(teks)))
  })
  const hargaSatuan = $derived(isi.jumlah > 0 ? isi.nilaiKontrak / isi.jumlah : 0)

  const muat = async () => {
    galatMuat = ''
    try {
      daftar = await api.procurement.rkbmdTersedia()
    } catch (err) {
      galatMuat = (err as { messageForUser?: string }).messageForUser ?? 'Daftar RKBMD gagal dimuat.'
    }
  }
  onMount(muat)

  const pilih = async (r: RkbmdTersedia) => {
    isi.rkbmdId = r.id
    isi.jumlah = r.sisa
    isi.paket ||= `Pengadaan ${r.namaBarang}`
    galat = {}
    await tick()
    document.getElementById('pgd-ganti')?.focus()
  }

  const tutup = () => {
    if (!menyimpan) onclose()
  }

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (menyimpan) return
    galatSimpan = ''
    galat = galatPengadaan(isi, terpilih?.sisa)
    if (Object.keys(galat).length) {
      await tick()
      document.querySelector<HTMLElement>('#pgd-form [aria-invalid="true"], #pgd-form .input--invalid')?.focus()
      return
    }
    menyimpan = true
    try {
      const hasil = await api.procurement.create($state.snapshot(isi))
      toast.success(`Paket ${hasil.nomor} tersimpan sebagai draft.`)
      onsaved()
    } catch (err) {
      galatSimpan = (err as { messageForUser?: string }).messageForUser ?? 'Paket gagal disimpan.'
    } finally {
      menyimpan = false
    }
  }
</script>

<Modal open title="Tambah Pengadaan" subtitle="Dibuat dari RKBMD yang sudah disetujui, tersimpan sebagai draft." wide onclose={tutup}>
  <form id="pgd-form" class="form-bagian" onsubmit={simpan} novalidate>
    <section aria-labelledby="pgd-h-rkbmd">
      <h3 id="pgd-h-rkbmd">Usulan RKBMD <span class="req">*</span></h3>
      {#if galatMuat}
        <div class="note note--danger"><Icon name="alert" /><div class="grow">{galatMuat}</div><button type="button" class="btn btn--sm" onclick={muat}>Coba lagi</button></div>
      {:else if !daftar}
        <p class="text-muted" role="status">Memuat RKBMD yang disetujui…</p>
      {:else if !daftar.length}
        <p class="note">Belum ada RKBMD pengadaan yang disetujui dan masih bersisa. <a href="#/perencanaan">Buka Perencanaan</a></p>
      {:else if terpilih}
        <div class="terpilih">
          <div class="grow">
            <strong>{terpilih.namaBarang}</strong>
            <div class="field__hint"><span class="mono">{terpilih.nomor}</span> · {terpilih.skpdNama} · TA {terpilih.tahunAnggaran}</div>
            <div class="field__hint">Disetujui {formatNumber(terpilih.jumlah)} {terpilih.satuan}, sisa {formatNumber(terpilih.sisa)}. Kode barang <span class="mono">{terpilih.kodeBarang}</span></div>
          </div>
          <button type="button" id="pgd-ganti" class="btn btn--sm" onclick={() => (isi.rkbmdId = '')}>Ganti</button>
        </div>
      {:else}
        <div class="input-group">
          <Icon name="search" />
          <input class="input" class:input--invalid={galat.rkbmdId} type="search" placeholder="Cari nomor, barang, atau SKPD" aria-label="Cari RKBMD" bind:value={cari} onkeydown={(e) => e.key === 'Enter' && e.preventDefault()} />
        </div>
        {#if galat.rkbmdId}<span class="field__error">{galat.rkbmdId}</span>{/if}
        <ul class="hasil">
          {#each cocok as r (r.id)}
            <li>
              <button type="button" onclick={() => pilih(r)}>
                <span class="grow">
                  <strong>{r.namaBarang}</strong>
                  <span class="field__hint">{r.nomor} · {r.skpdNama}</span>
                </span>
                <span class="nowrap">Sisa {formatNumber(r.sisa)} {r.satuan}</span>
              </button>
            </li>
          {:else}
            <li class="kosong">Tidak ada RKBMD yang cocok.</li>
          {/each}
        </ul>
      {/if}
    </section>

    <section aria-labelledby="pgd-h-kontrak">
      <h3 id="pgd-h-kontrak">Paket dan kontrak</h3>
      <div class="form-grid">
        <div class="field span-2">
          <label class="field__label" for="pgd-paket">Nama paket <span class="req">*</span></label>
          <input id="pgd-paket" class="input" maxlength="160" bind:value={isi.paket} aria-invalid={!!galat.paket} />
          {#if galat.paket}<span class="field__error">{galat.paket}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="pgd-metode">Metode <span class="req">*</span></label>
          <select id="pgd-metode" class="select" bind:value={isi.metode}>
            {#each Object.entries(METODE) as [kode, label] (kode)}<option value={kode}>{label}</option>{/each}
          </select>
        </div>
        <div class="field">
          <label class="field__label" for="pgd-penyedia">Penyedia {#if isi.metode !== 'SWAKELOLA'}<span class="req">*</span>{/if}</label>
          <input id="pgd-penyedia" class="input" maxlength="120" bind:value={isi.penyedia} aria-invalid={!!galat.penyedia} />
          {#if galat.penyedia}<span class="field__error">{galat.penyedia}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="pgd-jumlah">Jumlah {terpilih ? `(${terpilih.satuan})` : ''} <span class="req">*</span></label>
          <input id="pgd-jumlah" class="input" type="number" min="1" max={terpilih?.sisa} bind:value={isi.jumlah} aria-invalid={!!galat.jumlah} />
          {#if galat.jumlah}<span class="field__error">{galat.jumlah}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="pgd-nilai">Nilai kontrak <span class="req">*</span></label>
          <CurrencyInput id="pgd-nilai" bind:value={isi.nilaiKontrak} invalid={!!galat.nilaiKontrak} />
          {#if galat.nilaiKontrak}<span class="field__error">{galat.nilaiKontrak}</span>{/if}
          {#if isi.nilaiKontrak > 0 && isi.jumlah > 1}<span class="field__hint">Rata-rata {formatRupiah(hargaSatuan)} per {terpilih?.satuan ?? 'unit'}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="pgd-mulai">Tanggal mulai <span class="req">*</span></label>
          <input id="pgd-mulai" class="input" type="date" bind:value={isi.mulai} aria-invalid={!!galat.mulai} />
          {#if galat.mulai}<span class="field__error">{galat.mulai}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="pgd-selesai">Tanggal selesai <span class="req">*</span></label>
          <input id="pgd-selesai" class="input" type="date" min={isi.mulai} bind:value={isi.selesai} aria-invalid={!!galat.selesai} />
          {#if galat.selesai}<span class="field__error">{galat.selesai}</span>{/if}
        </div>
      </div>
    </section>

    {#if galatSimpan}<div class="note note--danger" role="alert"><Icon name="alert" /><span>{galatSimpan}</span></div>{/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={tutup} disabled={menyimpan}>Batal</button>
    <button class="btn btn--primary" type="submit" form="pgd-form" disabled={menyimpan || !daftar?.length}>
      <Icon name="check" size={15} /> {menyimpan ? 'Menyimpan…' : 'Simpan draft'}
    </button>
  {/snippet}
</Modal>

<style>
  .terpilih { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 10px; padding: 12px; border: 1px solid var(--brand); border-radius: var(--radius-sm); }
  .hasil { list-style: none; margin: 0; padding: 0; max-height: 230px; overflow-y: auto; border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .hasil li + li { border-top: 1px solid var(--border); }
  .hasil button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 48px; padding: 8px 12px; border: 0; background: none; color: var(--text); text-align: left; cursor: pointer; }
  .hasil button:hover { background: var(--brand-soft); }
  .hasil button:focus-visible { outline: 2px solid var(--brand); outline-offset: -2px; }
  .hasil .grow { display: flex; flex-direction: column; min-width: 0; }
  .kosong { padding: 12px; color: var(--muted); }
</style>

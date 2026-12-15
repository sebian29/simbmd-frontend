<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { Asset, Disposal } from '$lib/types'
  import { formatRupiah } from '$lib/utils/format'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  import CurrencyInput from './CurrencyInput.svelte'
  import PilihAset from './PilihAset.svelte'

  let { onclose, onsaved }: { onclose: () => void; onsaved: () => void } = $props()

  const CARA: { value: Disposal['cara']; label: string; ket: string }[] = [
    { value: 'PEMUSNAHAN', label: 'Pemusnahan', ket: 'Dibakar, dihancurkan, atau ditimbun' },
    { value: 'PENJUALAN', label: 'Penjualan', ket: 'Dijual, umumnya lewat lelang' },
    { value: 'HIBAH', label: 'Hibah', ket: 'Diserahkan tanpa penggantian' },
    { value: 'TUKAR_MENUKAR', label: 'Tukar menukar', ket: 'Diganti barang pihak lain' },
    { value: 'SEBAB_LAIN', label: 'Sebab lain', ket: 'Hilang, bencana, putusan pengadilan' },
  ]

  const sekarang = new Date()
  const hariIni = new Date(sekarang.getTime() - sekarang.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

  // Peran ini hanya boleh mengusulkan aset SKPD-nya sendiri.
  const skpdSendiri = ['PENGURUS_BARANG', 'KEPALA_SKPD', 'PENYIMPAN_BARANG'].includes(auth.user?.role ?? '')
    ? (auth.user?.skpdNama ?? '')
    : ''

  let skpdId = $state('')
  let siap = $state(!skpdSendiri)
  let muatGagal = $state(false)
  let aset = $state<Asset | null>(null)
  let cara = $state<Disposal['cara']>('PEMUSNAHAN')
  let alasan = $state('')
  let nilaiJual = $state(0)
  let tanggalUsulan = $state(hariIni)

  type Kunci = 'aset' | 'alasan' | 'tanggal'
  let errors = $state<Partial<Record<Kunci, string>>>({})
  let galatSimpan = $state('')
  let saving = $state<'DRAFT' | 'DIAJUKAN' | null>(null)

  const muatSkpd = async () => {
    muatGagal = false
    try {
      const daftar = await api.master.skpd()
      skpdId = daftar.find((s) => s.nama === skpdSendiri)?.id ?? ''
      siap = Boolean(skpdId)
      muatGagal = !skpdId
    } catch {
      muatGagal = true
    }
  }
  onMount(() => {
    if (skpdSendiri) void muatSkpd()
  })

  const tutup = () => {
    if (!saving) onclose()
  }

  const simpan = async (status: 'DRAFT' | 'DIAJUKAN') => {
    if (saving) return
    galatSimpan = ''
    errors = {
      aset: aset ? undefined : 'Pilih aset yang diusulkan.',
      alasan: alasan.trim() ? undefined : 'Isi alasan penghapusan.',
      tanggal: tanggalUsulan ? undefined : 'Isi tanggal usulan.',
    }
    if (!aset || Object.values(errors).some(Boolean)) {
      const id = errors.aset ? 'hps-aset-cari' : errors.alasan ? 'hps-alasan' : 'hps-tanggal'
      await tick()
      document.getElementById(id)?.focus()
      return
    }

    saving = status
    try {
      await api.disposal.create({
        asetId: aset.id,
        cara,
        alasan: alasan.trim(),
        nilaiJual: cara === 'PENJUALAN' && nilaiJual > 0 ? nilaiJual : undefined,
        tanggalUsulan,
        status,
      })
      toast.success(status === 'DRAFT' ? 'Usulan tersimpan sebagai draft.' : 'Usulan penghapusan diajukan.')
      onsaved()
    } catch (err) {
      galatSimpan = (err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan usulan.'
    } finally {
      saving = null
    }
  }
</script>

<Modal open title="Tambah Usulan Penghapusan" subtitle="Aset baru keluar dari daftar barang setelah usulan diselesaikan." wide onclose={tutup}>
  <form id="hps-form" class="form-bagian" onsubmit={(e) => { e.preventDefault(); void simpan('DIAJUKAN') }} novalidate>
    <section aria-labelledby="hps-h-aset">
      <h3 id="hps-h-aset">Aset <span class="req">*</span></h3>
      {#if muatGagal}
        <div class="note note--danger">
          <Icon name="alert" /><div class="grow">SKPD akun Anda gagal dimuat.</div>
          <button type="button" class="btn btn--sm" onclick={muatSkpd}>Coba lagi</button>
        </div>
      {:else if siap}
        <PilihAset id="hps-aset" bind:aset {skpdId} error={errors.aset} onpilih={() => (errors.aset = undefined)} />
      {:else}
        <p class="field__hint">Memuat…</p>
      {/if}
      {#if aset}
        <p class="field__hint">
          Nilai perolehan {formatRupiah(aset.nilaiPerolehan)}, nilai buku {formatRupiah(aset.nilaiBuku)}.
        </p>
      {/if}
    </section>

    <section aria-labelledby="hps-h-usulan">
      <h3 id="hps-h-usulan">Usulan</h3>
      <fieldset class="pilihan-kartu">
        <legend class="field__label">Cara penghapusan</legend>
        <div>
          {#each CARA as c (c.value)}
            <label class:aktif={cara === c.value}>
              <input type="radio" name="cara" value={c.value} bind:group={cara} />
              <span><strong>{c.label}</strong><small>{c.ket}</small></span>
            </label>
          {/each}
        </div>
      </fieldset>
      {#if cara === 'PEMUSNAHAN'}
        <p class="field__hint">Pelaksanaan pemusnahan wajib dituangkan dalam berita acara.</p>
      {/if}

      <div class="form-grid">
        <div class="field span-2">
          <label class="field__label" for="hps-alasan">Alasan <span class="req">*</span></label>
          <textarea
            id="hps-alasan"
            class="textarea"
            class:textarea--invalid={errors.alasan}
            rows="3"
            placeholder="Contoh: rusak berat dan tidak ekonomis untuk diperbaiki"
            bind:value={alasan}
            oninput={() => (errors.alasan = undefined)}
          ></textarea>
          {#if errors.alasan}<span class="field__error">{errors.alasan}</span>{/if}
        </div>
        <div class="field">
          <label class="field__label" for="hps-tanggal">Tanggal usulan <span class="req">*</span></label>
          <input
            id="hps-tanggal"
            type="date"
            class="input"
            class:input--invalid={errors.tanggal}
            bind:value={tanggalUsulan}
            oninput={() => (errors.tanggal = undefined)}
          />
          {#if errors.tanggal}<span class="field__error">{errors.tanggal}</span>{/if}
        </div>
        {#if cara === 'PENJUALAN'}
          <div class="field">
            <label class="field__label" for="hps-jual">Perkiraan nilai jual</label>
            <CurrencyInput id="hps-jual" bind:value={nilaiJual} />
          </div>
        {/if}
      </div>
    </section>

    {#if galatSimpan}
      <div class="note note--danger" role="alert"><Icon name="alert" /><span>{galatSimpan}</span></div>
    {/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={tutup} disabled={saving !== null}>Batal</button>
    <button class="btn" type="button" onclick={() => simpan('DRAFT')} disabled={saving !== null}>
      {saving === 'DRAFT' ? 'Menyimpan…' : 'Simpan draft'}
    </button>
    <button class="btn btn--primary" type="submit" form="hps-form" disabled={saving !== null}>
      <Icon name="check" size={15} /> {saving === 'DIAJUKAN' ? 'Mengajukan…' : 'Ajukan usulan'}
    </button>
  {/snippet}
</Modal>

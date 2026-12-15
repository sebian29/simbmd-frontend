<script lang="ts">
  import { onMount, tick } from 'svelte'
  import { api } from '$lib/api'
  import { type Asset, type KomptabilitasConfig, type Maintenance } from '$lib/types'
  import { hitungTambahanUmur } from '$lib/pemeliharaan'
  import { posisiPenyusutan, teksMasa } from '$lib/penyusutan'
  import { formatNumber, formatRupiah } from '$lib/utils/format'
  import { toast } from '$lib/stores/toast.svelte'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'
  import CurrencyInput from './CurrencyInput.svelte'
  import PilihAset from './PilihAset.svelte'

  let { onclose, onsaved }: { onclose: () => void; onsaved: () => void } = $props()

  const JENIS: { value: Maintenance['jenis']; label: string; ket: string }[] = [
    { value: 'BERKALA', label: 'Berkala', ket: 'Perawatan rutin terjadwal' },
    { value: 'PERBAIKAN', label: 'Perbaikan', ket: 'Memulihkan kerusakan' },
    { value: 'REHABILITASI', label: 'Rehabilitasi', ket: 'Perbaikan besar agar layak pakai' },
  ]

  const sekarang = new Date()
  const hariIni = new Date(sekarang.getTime() - sekarang.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

  let aset = $state<Asset | null>(null)
  let jenis = $state<Maintenance['jenis']>('BERKALA')
  let pelaksana = $state('')
  let biaya = $state(0)
  let tanggalMulai = $state(hariIni)
  let config = $state<KomptabilitasConfig | null>(null)
  let configGagal = $state(false)
  let errors = $state<Partial<Record<'aset' | 'pelaksana' | 'biaya' | 'tanggal', string>>>({})
  let galatSimpan = $state('')
  let saving = $state(false)

  onMount(() => {
    api.master
      .komptabilitas()
      .then((c) => (config = c))
      .catch(() => (configGagal = true))
  })

  const bersejarah = $derived(aset?.posReklasifikasi === 'BERSEJARAH')
  const perkiraan = $derived(
    aset && config && !bersejarah && biaya > 0 ? hitungTambahanUmur(aset, biaya, config.pemeliharaanMatriks) : null,
  )

  // Posisi pada bulan pekerjaan, sebelum dan sesudah biaya dikapitalisasi.
  const dampak = $derived.by(() => {
    if (!aset || !perkiraan || !tanggalMulai) return null
    const tambah = perkiraan.tambahTahun
    return {
      sebelum: posisiPenyusutan(aset, tanggalMulai),
      sesudah: posisiPenyusutan(
        {
          ...aset,
          nilaiPerolehan: aset.nilaiPerolehan + biaya,
          umurEkonomis: aset.umurEkonomis + tambah,
          penyesuaian: [...(aset.penyesuaian ?? []), { tanggal: tanggalMulai, nilai: biaya, tambahTahun: tambah }],
        },
        tanggalMulai,
      ),
    }
  })

  const tutup = () => {
    if (!saving) onclose()
  }

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving) return
    galatSimpan = ''
    errors = {
      aset: aset ? undefined : 'Pilih aset yang akan dipelihara.',
      pelaksana: pelaksana.trim() ? undefined : 'Isi nama pelaksana.',
      biaya: biaya > 0 ? undefined : 'Biaya harus lebih dari nol.',
      tanggal: tanggalMulai ? undefined : 'Isi tanggal mulai.',
    }
    if (!aset || Object.values(errors).some(Boolean)) {
      const id = errors.aset ? 'mnt-aset-cari' : errors.pelaksana ? 'mnt-pelaksana' : errors.biaya ? 'mnt-biaya' : 'mnt-tanggal'
      await tick()
      document.getElementById(id)?.focus()
      return
    }

    saving = true
    try {
      await api.maintenance.create({
        nomor: `PMLH/${Date.now().toString().slice(-6)}`,
        asetId: aset.id,
        asetNama: aset.nama,
        kodeRegister: aset.kodeRegister,
        skpdNama: aset.skpdNama,
        jenis,
        pelaksana: pelaksana.trim(),
        biaya,
        tanggalMulai,
        kondisiSetelah: aset.kondisi,
        status: 'DIRENCANAKAN',
        workflowStatus: 'DRAFT',
      })
      toast.success('Pekerjaan pemeliharaan tersimpan sebagai draft.')
      onsaved()
    } catch (err) {
      galatSimpan = (err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan pemeliharaan.'
    } finally {
      saving = false
    }
  }

</script>

<Modal open title="Tambah Pemeliharaan" subtitle="Tersimpan sebagai draft, lalu diajukan lewat alur kerja." wide onclose={tutup}>
  <form id="mnt-form" class="form-bagian" onsubmit={simpan} novalidate>
    <section aria-labelledby="mnt-h-aset">
      <h3 id="mnt-h-aset">Aset <span class="req">*</span></h3>

      <PilihAset id="mnt-aset" bind:aset error={errors.aset} onpilih={() => (errors.aset = undefined)} />
    </section>

    <section aria-labelledby="mnt-h-kerja">
      <h3 id="mnt-h-kerja">Pekerjaan</h3>
      <div class="form-grid">
        <fieldset class="pilihan-kartu span-2">
          <legend class="field__label">Jenis pemeliharaan</legend>
          <div>
            {#each JENIS as j (j.value)}
              <label class:aktif={jenis === j.value}>
                <input type="radio" name="jenis" value={j.value} bind:group={jenis} />
                <span><strong>{j.label}</strong><small>{j.ket}</small></span>
              </label>
            {/each}
          </div>
        </fieldset>

        <div class="field span-2">
          <label class="field__label" for="mnt-pelaksana">Pelaksana <span class="req">*</span></label>
          <input
            id="mnt-pelaksana"
            class="input"
            class:input--invalid={errors.pelaksana}
            placeholder="Nama bengkel, penyedia, atau tim internal"
            bind:value={pelaksana}
            oninput={() => (errors.pelaksana = undefined)}
          />
          {#if errors.pelaksana}<span class="field__error">{errors.pelaksana}</span>{/if}
        </div>

        <div class="field">
          <label class="field__label" for="mnt-biaya">Biaya <span class="req">*</span></label>
          <CurrencyInput id="mnt-biaya" bind:value={biaya} invalid={Boolean(errors.biaya)} oninput={() => (errors.biaya = undefined)} />
          {#if errors.biaya}<span class="field__error">{errors.biaya}</span>{/if}
        </div>

        <div class="field">
          <label class="field__label" for="mnt-tanggal">Tanggal mulai <span class="req">*</span></label>
          <input
            id="mnt-tanggal"
            type="date"
            class="input"
            class:input--invalid={errors.tanggal}
            bind:value={tanggalMulai}
            oninput={() => (errors.tanggal = undefined)}
          />
          {#if errors.tanggal}<span class="field__error">{errors.tanggal}</span>{/if}
        </div>
      </div>
    </section>

    <section aria-labelledby="mnt-h-dampak" aria-live="polite">
      <h3 id="mnt-h-dampak">Perkiraan setelah pekerjaan selesai</h3>
      {#if !aset || !(biaya > 0)}
        <p class="field__hint">Pilih aset dan isi biaya untuk melihat perubahan nilai dan masa manfaat.</p>
      {:else if bersejarah}
        <p class="field__hint">Aset bersejarah dicatat tanpa nilai, jadi biaya ini tidak menambah nilai maupun masa manfaat.</p>
      {:else if !dampak}
        <p class="field__hint">
          {configGagal ? 'Matriks masa manfaat gagal dimuat, perkiraan tidak tersedia.' : 'Isi tanggal mulai untuk melihat perkiraan.'}
        </p>
      {:else}
        <table class="dampak">
          <thead>
            <tr><th scope="col"><span class="sr-only">Keterangan</span></th><th scope="col">Sebelum</th><th scope="col">Sesudah</th></tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Nilai perolehan</th>
              <td>{formatRupiah(aset.nilaiPerolehan)}</td>
              <td><strong>{formatRupiah(aset.nilaiPerolehan + biaya)}</strong></td>
            </tr>
            <tr>
              <th scope="row">Akumulasi penyusutan</th>
              <td>{formatRupiah(dampak.sebelum.akumulasiPenyusutan)}</td>
              <td><strong>{formatRupiah(dampak.sesudah.akumulasiPenyusutan)}</strong></td>
            </tr>
            <tr>
              <th scope="row">Nilai buku</th>
              <td>{formatRupiah(dampak.sebelum.nilaiBuku)}</td>
              <td><strong>{formatRupiah(dampak.sesudah.nilaiBuku)}</strong></td>
            </tr>
            {#if aset.kib !== 'A'}
              <tr>
                <th scope="row">Sisa masa manfaat</th>
                <td>{teksMasa(dampak.sebelum.sisaBulan)}</td>
                <td><strong>{teksMasa(dampak.sesudah.sisaBulan)}</strong></td>
              </tr>
              <tr>
                <th scope="row">Penyusutan per bulan</th>
                <td>{formatRupiah(dampak.sebelum.bebanBulanan)}</td>
                <td><strong>{formatRupiah(dampak.sesudah.bebanBulanan)}</strong></td>
              </tr>
            {/if}
          </tbody>
        </table>
        {#if aset.kib === 'A'}
          <p class="field__hint">Tanah tidak disusutkan, jadi tidak ada tambahan masa manfaat.</p>
        {:else if perkiraan}
          <p class="field__hint">
            Posisi pada bulan pekerjaan dimulai. Biaya setara {formatNumber(Math.round(perkiraan.persen * 10) / 10)}% nilai
            perolehan{perkiraan.melebihi ? ' (batas maksimal)' : ''}, umur ekonomis bertambah {perkiraan.tambahTahun} tahun.
          </p>
        {/if}
      {/if}
    </section>

    {#if galatSimpan}
      <div class="note note--danger" role="alert"><Icon name="alert" /><span>{galatSimpan}</span></div>
    {/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={tutup} disabled={saving}>Batal</button>
    <button class="btn btn--primary" type="submit" form="mnt-form" disabled={saving}>
      <Icon name="check" size={15} /> {saving ? 'Menyimpan…' : 'Simpan draft'}
    </button>
  {/snippet}
</Modal>

<style>
  .dampak { width: 100%; border-collapse: collapse; font-size: 13px; }
  .dampak th, .dampak td { padding: 7px 8px; border-bottom: 1px solid var(--border); text-align: right; }
  .dampak th:first-child { text-align: left; padding-left: 0; font-weight: 500; }
  .dampak td { white-space: nowrap; }
  @media (max-width: 480px) { .dampak { font-size: 12px; } .dampak th, .dampak td { padding-inline: 4px; } }
  .dampak thead th { font-size: 11.5px; font-weight: 600; color: var(--muted); }
</style>

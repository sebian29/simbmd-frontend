<script lang="ts">
  import { onDestroy } from 'svelte'
  import { imporAset } from '$lib/stores/impor-aset.svelte'
  import { KOLOM_IMPOR, MAKS_BARIS, kolomAsing, kolomKurang, type BarisImpor } from '$lib/impor'
  import { unduhTemplatCsv, unduhTemplatExcel, type KemajuanBaca } from '$lib/impor-berkas'
  import { persen, teksUkuran } from '$lib/impor-batch'
  import { formatNumber } from '$lib/utils/format'
  import Modal from './Modal.svelte'
  import Icon from './Icon.svelte'

  let { onclose }: { onclose: () => void } = $props()

  const kolom = KOLOM_IMPOR.aset

  let berkas = $state('')
  let baris = $state.raw<BarisImpor[]>([])
  let baca = $state<KemajuanBaca | null>(null)
  let galat = $state('')
  let izinkanKembar = $state(false)
  let pekerja: Worker | null = null

  const asing = $derived(baris.length ? kolomAsing('aset', baris) : [])
  // Membaca berkas jauh lebih cepat daripada mengurainya.
  const bagianBaca = $derived(baca ? persen(baca.tahap === 'membaca' ? baca.bagian * 0.3 : 0.3 + baca.bagian * 0.7, 1) : 0)

  const hentikanPekerja = () => {
    pekerja?.terminate()
    pekerja = null
  }
  onDestroy(hentikanPekerja)

  const periksa = (hasil: BarisImpor[]) => {
    const kurang = kolomKurang('aset', hasil)
    if (!hasil.length) galat = 'Berkas tidak berisi baris data.'
    else if (kurang.length) galat = `Kolom wajib tidak ada di judul berkas: ${kurang.join(', ')}.`
    else if (hasil.length > MAKS_BARIS.aset) galat = `Maksimal ${formatNumber(MAKS_BARIS.aset)} baris per berkas. Bagi berkas menjadi beberapa bagian.`
    else baris = hasil
  }

  const pilih = (event: Event & { currentTarget: HTMLInputElement }) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    hentikanPekerja()
    berkas = file.name
    baris = []
    galat = ''
    baca = { tahap: 'membaca', bagian: 0, byteDibaca: 0, byteTotal: file.size }
    pekerja = new Worker(new URL('../impor.worker.ts', import.meta.url), { type: 'module' })
    pekerja.onmessage = ({ data }: MessageEvent<{ kemajuan?: KemajuanBaca; baris?: BarisImpor[]; galat?: string }>) => {
      if (data.kemajuan) {
        baca = data.kemajuan
        return
      }
      baca = null
      hentikanPekerja()
      if (data.galat) galat = data.galat
      else periksa(data.baris ?? [])
    }
    pekerja.onerror = () => {
      baca = null
      galat = 'Berkas tidak dapat diproses.'
      hentikanPekerja()
    }
    pekerja.postMessage(file)
  }

  const mulai = () => {
    void imporAset.mulai(berkas, baris, izinkanKembar)
    onclose()
  }
</script>

<Modal open title="Impor Data Aset" subtitle="Dari CSV atau Excel (.xlsx). Impor berjalan di latar belakang." wide {onclose}>
  {#if imporAset.berjalan}
    <p class="note"><Icon name="info" /><span>Impor <strong>{imporAset.berkas}</strong> masih berjalan. Tunggu selesai atau hentikan dari panel di kanan bawah.</span></p>
  {:else}
    <h3 class="langkah">1. Siapkan berkas</h3>
    <p>Kolom wajib: <span class="mono kolom">{kolom.wajib.join(', ')}</span></p>
    <p>Kolom pilihan: <span class="mono kolom">{kolom.pilihan.join(', ')}</span></p>
    <p class="text-muted text-sm">
      <span class="mono">kode</span> memakai kode barang dari Master Data. <span class="mono">skpd</span> diisi nama, singkatan, atau kode SKPD.
      <span class="mono">lokasi</span> harus sudah terdaftar pada SKPD itu. Kode register, NIBAR, dan kode label dibuat sistem.
    </p>
    <div class="row row--wrap gap-8">
      <button type="button" class="btn btn--sm" onclick={() => unduhTemplatExcel('aset')}><Icon name="download" size={14} /> Templat Excel</button>
      <button type="button" class="btn btn--sm" onclick={() => unduhTemplatCsv('aset')}><Icon name="download" size={14} /> Templat CSV</button>
    </div>

    <h3 class="langkah">2. Pilih berkas</h3>
    <label class="field">
      <span class="field__label">Berkas CSV atau .xlsx, paling banyak {formatNumber(MAKS_BARIS.aset)} baris</span>
      <input id="impor-aset-berkas" class="input" type="file" accept=".csv,.xlsx,text/csv" onchange={pilih} />
    </label>

    {#if baca}
      <div class="proses" role="status">
        <p>{baca.tahap === 'membaca' ? 'Membaca' : 'Mengurai'} {berkas} ({teksUkuran(baca.byteTotal)}) {bagianBaca}%</p>
        <progress max="100" value={bagianBaca}></progress>
      </div>
    {:else if galat}
      <p class="note note--danger mt-16" role="alert"><Icon name="alert" /><span>{galat}</span></p>
    {:else if baris.length}
      <p class="note mt-16" role="status">
        <Icon name="checkCircle" />
        <span><strong>{formatNumber(baris.length)} baris</strong> dari {berkas} siap diimpor. Baris yang tidak sah dilewati dan bisa diunduh untuk diperbaiki.</span>
      </p>
      {#if asing.length}<p class="text-muted text-sm">Kolom ini tidak dikenal dan diabaikan: <span class="mono">{asing.join(', ')}</span></p>{/if}
      <div class="table-wrap">
        <table class="table table--compact">
          <caption class="text-sm text-muted">Tiga baris pertama</caption>
          <thead><tr><th>Nama</th><th>Kode</th><th>SKPD</th><th>Lokasi</th><th>Tanggal</th><th>Nilai</th></tr></thead>
          <tbody>
            {#each baris.slice(0, 3) as b, i (i)}
              <tr><td>{b.nama}</td><td class="mono">{b.kode}</td><td>{b.skpd}</td><td>{b.lokasi}</td><td>{b.tanggal_perolehan}</td><td>{b.nilai_perolehan}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="text-muted text-sm">
        Baris duplikat ditolak. Duplikat berarti nama, kode, SKPD, lokasi, ruangan, tanggal, nilai, nomor dokumen, merk, tipe, dan spesifikasinya sama.
      </p>
      <label class="checkbox">
        <input type="checkbox" bind:checked={izinkanKembar} />
        Baris kembar di berkas ini adalah barang berbeda (misalnya 10 kursi yang sama)
      </label>
      {#if izinkanKembar}<p class="text-muted text-sm">Baris yang sama dengan aset yang sudah terdaftar tetap ditolak.</p>{/if}
    {/if}
  {/if}
  {#snippet footer()}
    <button class="btn" type="button" onclick={onclose}>Tutup</button>
    <button class="btn btn--primary" type="button" onclick={mulai} disabled={!baris.length || imporAset.berjalan}>
      <Icon name="check" size={15} /> Mulai impor
    </button>
  {/snippet}
</Modal>

<style>
  .langkah { font-size: 13px; margin: 18px 0 8px; }
  .langkah:first-of-type { margin-top: 0; }
  .kolom { overflow-wrap: anywhere; }
  .proses { margin-top: 12px; }
  .proses progress { width: 100%; height: 10px; accent-color: var(--brand); }
  caption { text-align: left; padding-bottom: 6px; }
</style>

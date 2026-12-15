<script lang="ts">
  import { KOLOM_IMPOR, galatImpor, kolomAsing, kolomKurang, type BarisImpor, type JenisImpor } from '$lib/impor'
  import { bacaBerkasImpor, unduhGalat, unduhTemplatCsv, unduhTemplatExcel, type KemajuanBaca } from '$lib/impor-berkas'
  import { persen, teksUkuran } from '$lib/impor-batch'

  /** onbaca hanya dipanggil dengan baris bila seluruh baris lolos validasi; selain itu dipanggil dengan daftar kosong. */
  let { jenis, rujukan = [], onbaca, nonaktif = false }: {
    jenis: JenisImpor
    rujukan?: string[]
    onbaca: (baris: BarisImpor[], info?: { nama: string; ukuran: number; kolomAsing: string[] }) => void
    nonaktif?: boolean
  } = $props()

  let galat = $state<string[]>([])
  let kemajuan = $state<KemajuanBaca | 'memeriksa' | null>(null)
  let berkas = $state<{ nama: string; ukuran: number; baris: number } | null>(null)
  let asing = $state<string[]>([])
  const kolom = $derived(KOLOM_IMPOR[jenis])
  const membaca = $derived(kemajuan !== null)

  const giliran = () => new Promise<void>((r) => setTimeout(r, 0))

  const labelProgres = (k: KemajuanBaca | 'memeriksa') =>
    k === 'memeriksa'
      ? 'Memeriksa isi berkas…'
      : k.tahap === 'membaca'
        ? `Membaca berkas… ${teksUkuran(k.byteDibaca)} dari ${teksUkuran(k.byteTotal)}`
        : 'Mengurai isi berkas…'
  const nilaiProgres = (k: KemajuanBaca | 'memeriksa') => (k === 'memeriksa' ? 100 : persen(k.bagian, 1))

  const pilih = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    galat = []
    asing = []
    berkas = null
    onbaca([])
    try {
      kemajuan = { tahap: 'membaca', bagian: 0, byteDibaca: 0, byteTotal: file.size }
      const baris = await bacaBerkasImpor(file, (k) => (kemajuan = k))
      kemajuan = 'memeriksa'
      await giliran()
      const kurang = kolomKurang(jenis, baris)
      galat = !baris.length ? ['Tidak ada baris data di bawah judul kolom.'] : kurang.length ? [`Kolom wajib tidak ada di berkas: ${kurang.join(', ')}. Periksa baris judul pada baris pertama.`] : galatImpor(jenis, baris, rujukan)
      asing = kolomAsing(jenis, baris)
      if (galat.length) onbaca([])
      else {
        berkas = { nama: file.name, ukuran: file.size, baris: baris.length }
        onbaca(baris, { nama: file.name, ukuran: file.size, kolomAsing: asing })
      }
    } catch (err) {
      galat = [(err as Error).message || 'Berkas tidak dapat dibaca.']
      onbaca([])
    } finally {
      kemajuan = null
      // Berkas yang sama bisa dipilih lagi setelah diperbaiki.
      input.value = ''
    }
  }
</script>

<div class="field">
  <label class="field__label" for="impor-{jenis}">Berkas Excel atau CSV {kolom.label}</label>
  <input
    id="impor-{jenis}"
    class="input"
    type="file"
    accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    onchange={pilih}
    disabled={nonaktif || membaca}
  />
  <span class="field__hint">
    Kolom wajib: {kolom.wajib.join(', ')}. Kolom pilihan: {kolom.pilihan.join(', ')}. Baris pertama berisi judul kolom; hanya sheet pertama yang dibaca.
  </span>
  <div class="row gap-8 row--wrap">
    <button class="btn btn--sm unduh" type="button" onclick={() => unduhTemplatExcel(jenis)}>Unduh templat Excel</button>
    <button class="btn btn--sm unduh" type="button" onclick={() => unduhTemplatCsv(jenis)}>Unduh templat CSV</button>
  </div>
</div>

{#if kemajuan}
  <div class="mt-8" role="status" aria-live="polite">
    <div class="text-sm mb-4">{labelProgres(kemajuan)}</div>
    <div class="progress" role="progressbar" aria-label="Kemajuan membaca berkas" aria-valuemin="0" aria-valuemax="100" aria-valuenow={nilaiProgres(kemajuan)}>
      <div class="progress__bar" style="width:{nilaiProgres(kemajuan)}%"></div>
    </div>
  </div>
{:else if berkas}
  <p class="text-sm mt-8" role="status">
    <strong>{berkas.nama}</strong> ({teksUkuran(berkas.ukuran)}): {berkas.baris.toLocaleString('id-ID')} baris lolos pemeriksaan.
  </p>
  {#if asing.length}
    <p class="text-sm text-muted">Kolom {asing.join(', ')} tidak dikenal dan diabaikan.</p>
  {/if}
{/if}
{#if galat.length}
  <div class="note note--danger mt-8" role="alert">
    <div class="galat">
      <strong>Berkas belum bisa diimpor ({galat.length.toLocaleString('id-ID')} masalah).</strong>
      <ul>{#each galat.slice(0, 8) as g (g)}<li>{g}</li>{/each}</ul>
      {#if galat.length > 8}
        <span>dan {galat.length - 8} masalah lain.</span>
        <button class="btn btn--sm unduh" type="button" onclick={() => unduhGalat(galat, `galat-impor-${jenis}.csv`)}>Unduh semua masalah</button>
      {/if}
    </div>
  </div>
{/if}

<style>
  .unduh { display: inline-flex; align-items: center; align-self: flex-start; min-height: 44px; }
  ul { margin: 4px 0 0; padding-left: 16px; }
  .galat { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
</style>

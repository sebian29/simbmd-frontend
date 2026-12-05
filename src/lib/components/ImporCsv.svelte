<script lang="ts">
  import { KOLOM_IMPOR, bacaCsv, galatImpor, templatCsv, type BarisImpor, type JenisImpor } from '$lib/impor'

  /** onbaca hanya dipanggil bila seluruh baris lolos validasi. */
  let { jenis, namaSkpd = [], onbaca }: { jenis: JenisImpor; namaSkpd?: string[]; onbaca: (baris: BarisImpor[]) => void } = $props()

  let galat = $state<string[]>([])
  const kolom = $derived(KOLOM_IMPOR[jenis])
  const templat = $derived(`data:text/csv;charset=utf-8,${encodeURIComponent(templatCsv(jenis))}`)

  const pilih = async (event: Event & { currentTarget: HTMLInputElement }) => {
    const input = event.currentTarget
    const file = input.files?.[0]
    if (!file) return
    try {
      const baris = bacaCsv(await file.text())
      galat = galatImpor(jenis, baris, namaSkpd)
      onbaca(galat.length ? [] : baris)
    } catch {
      galat = ['Berkas tidak dapat dibaca.']
      onbaca([])
    }
    // Berkas yang sama bisa dipilih lagi setelah diperbaiki.
    input.value = ''
  }
</script>

<div class="field">
  <label class="field__label" for="impor-{jenis}">Berkas CSV {kolom.label}</label>
  <input id="impor-{jenis}" class="input" type="file" accept=".csv,text/csv" onchange={pilih} />
  <span class="field__hint">
    Kolom wajib: {kolom.wajib.join(', ')}. Kolom pilihan: {kolom.pilihan.join(', ')}. Dari Excel, simpan sebagai CSV.
  </span>
  <a class="text-sm unduh" href={templat} download="templat-{jenis}.csv">Unduh templat CSV</a>
</div>
{#if galat.length}
  <div class="note note--danger mt-8" role="alert">
    <div>
      <strong>Berkas belum bisa diimpor.</strong>
      <ul>{#each galat.slice(0, 8) as g (g)}<li>{g}</li>{/each}</ul>
      {#if galat.length > 8}<span>dan {galat.length - 8} kesalahan lain.</span>{/if}
    </div>
  </div>
{/if}

<style>
  .unduh { display: inline-flex; align-items: center; align-self: flex-start; min-height: 44px; }
  ul { margin: 4px 0 0; padding-left: 16px; }
</style>

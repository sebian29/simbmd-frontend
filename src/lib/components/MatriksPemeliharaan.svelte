<script lang="ts">
  import { KIB_REF, type KibPemeliharaan, type MatriksPemeliharaanPerKib } from '$lib/types'
  import { KIB_PEMELIHARAAN, galatMatriks } from '$lib/pemeliharaan'

  let { matriks = $bindable(), disabled = false }: { matriks: MatriksPemeliharaanPerKib; disabled?: boolean } = $props()

  let kib = $state<KibPemeliharaan>('B')
  const aktif = $derived(matriks[kib])
  const galat = $derived(galatMatriks(aktif))

  const tambahBaris = () => {
    const r = aktif.rentang
    const bawah = r.length > 1 ? r[r.length - 2].sampaiPersen : 0
    r.splice(r.length - 1, 0, { sampaiPersen: (bawah + 100) / 2, tambahTahun: r[r.length - 1].tambahTahun })
  }
</script>

<label class="field pilih">
  <span class="field__label">Golongan KIB</span>
  <select class="select" bind:value={kib}>
    {#each KIB_PEMELIHARAAN as code (code)}
      <option value={code}>{code}: {KIB_REF[code].nama}{galatMatriks(matriks[code]) ? ' (belum valid)' : ''}</option>
    {/each}
  </select>
  <span class="field__hint">Tanah tidak memiliki matriks karena tidak disusutkan.</span>
</label>

<div class="gulir mt-16">
  <table class="table table--compact">
    <caption class="text-sm text-muted">Biaya pemeliharaan sebagai persen dari nilai aset</caption>
    <thead>
      <tr>
        <th scope="col">Di atas</th>
        <th scope="col">Sampai dengan (%)</th>
        <th scope="col">Tambah masa manfaat (tahun)</th>
        <th scope="col"><span class="sr">Aksi</span></th>
      </tr>
    </thead>
    <tbody>
      {#each aktif.rentang as baris, i (baris)}
        <tr>
          <td>{i ? aktif.rentang[i - 1].sampaiPersen : 0}%</td>
          <td>
            <input class="input" type="number" min="0" max="100" step="any" aria-label="Batas atas rentang {i + 1}"
              bind:value={baris.sampaiPersen} disabled={disabled || i === aktif.rentang.length - 1} />
          </td>
          <td>
            <input class="input" type="number" min="0" step="1" aria-label="Tambahan tahun rentang {i + 1}"
              bind:value={baris.tambahTahun} {disabled} />
          </td>
          <td>
            {#if !disabled && i < aktif.rentang.length - 1}
              <button type="button" class="btn btn--sm" onclick={() => aktif.rentang.splice(i, 1)} aria-label="Hapus rentang {i + 1}">Hapus</button>
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
{#if !disabled}<button type="button" class="btn mt-8" onclick={tambahBaris}>Tambah rentang</button>{/if}

<label class="field mt-16 pilih">
  <span class="field__label">Maksimal pertambahan bila biaya melebihi nilai aset (%)</span>
  <input class="input" type="number" min="0" max="100" step="any" bind:value={aktif.maksPersenMasaManfaat} {disabled} />
  <span class="field__hint">Persen dari masa manfaat aset. Contoh: {aktif.maksPersenMasaManfaat}% dari 10 tahun = {Math.round((10 * (aktif.maksPersenMasaManfaat || 0)) / 100)} tahun.</span>
</label>
{#if galat}<p class="field__error mt-8" role="alert">{galat}</p>{/if}

<style>
  .pilih { max-width: 460px; }
  .gulir { overflow-x: auto; }
  .gulir input { min-width: 90px; max-width: 150px; }
  caption { text-align: left; padding-bottom: 6px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>

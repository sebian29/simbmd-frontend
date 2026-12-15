<script lang="ts">
  import { JENIS_DOKUMEN_LABEL, type AssetDocument, type JenisDokumen, type KibCode } from '$lib/types'
  import { formatBytes } from '$lib/utils/format'
  import { toast } from '$lib/stores/toast.svelte'
  import Icon from './Icon.svelte'

  let {
    dokumen = $bindable(),
    kib,
    dibayar,
  }: {
    dokumen: AssetDocument[]
    kib: KibCode
    /** Perolehan lewat anggaran, sehingga ada SP2D. */
    dibayar: boolean
  } = $props()

  const BATAS = 5 * 1024 * 1024
  const TIPE = ['application/pdf', 'image/jpeg', 'image/png']

  /** Dokumen yang lazim menyertai tiap golongan; sifatnya anjuran, bukan syarat simpan. */
  const ANJURAN: Record<KibCode, JenisDokumen[]> = {
    A: ['SERTIFIKAT', 'BAST', 'SP2D'],
    B: ['BAST', 'SP2D', 'FAKTUR', 'BPKB'],
    C: ['IMB', 'BAST', 'SP2D', 'KONTRAK'],
    D: ['BAST', 'SP2D', 'KONTRAK'],
    E: ['BAST', 'SP2D', 'FAKTUR'],
    F: ['KONTRAK', 'SP2D', 'IMB'],
    G: ['BAST', 'SP2D', 'KONTRAK'],
  }
  const anjuran = $derived(ANJURAN[kib].filter((j) => dibayar || j !== 'SP2D'))
  const sudahAda = (jenis: JenisDokumen) => dokumen.some((d) => d.jenis === jenis)

  let jenisDipilih = $state<JenisDokumen>('LAINNYA')
  let membaca = $state(false)

  const baca = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(file)
    })

  const unggah = async (event: Event & { currentTarget: HTMLInputElement }, jenis: JenisDokumen) => {
    const input = event.currentTarget
    const berkas = Array.from(input.files ?? [])
    input.value = ''
    membaca = true
    for (const file of berkas) {
      if (!TIPE.includes(file.type)) toast.error(`${file.name}: gunakan PDF, JPG, atau PNG.`)
      else if (file.size > BATAS) toast.error(`${file.name} melebihi 5 MB.`)
      else {
        try {
          const url = await baca(file)
          dokumen = [
            ...dokumen,
            { id: `doc-${crypto.randomUUID()}`, nama: file.name, jenis, url, ukuran: file.size, diunggahPada: new Date().toISOString() },
          ]
        } catch {
          toast.error(`${file.name} gagal dibaca.`)
        }
      }
    }
    membaca = false
  }

  const hapus = (id: string) => (dokumen = dokumen.filter((d) => d.id !== id))
</script>

<div class="anjuran">
  <p class="field__hint">Dokumen yang lazim untuk golongan ini. Boleh disusulkan lewat ubah aset.</p>
  <ul>
    {#each anjuran as jenis (jenis)}
      <li>
        <label class="pilih" class:ada={sudahAda(jenis)}>
          <input class="sr-only" type="file" accept=".pdf,.jpg,.jpeg,.png" multiple disabled={membaca} onchange={(e) => unggah(e, jenis)} />
          <Icon name={sudahAda(jenis) ? 'check' : 'upload'} size={15} />
          <span>{JENIS_DOKUMEN_LABEL[jenis]}</span>
          <span class="pilih__aksi">{sudahAda(jenis) ? 'Tambah berkas' : 'Unggah'}</span>
        </label>
      </li>
    {/each}
  </ul>
</div>

<div class="lain">
  <div class="field">
    <label class="field__label" for="dok-jenis">Jenis dokumen lain</label>
    <select id="dok-jenis" class="select" bind:value={jenisDipilih}>
      {#each Object.entries(JENIS_DOKUMEN_LABEL) as [kode, label] (kode)}
        {#if kode !== 'FOTO'}<option value={kode}>{label}</option>{/if}
      {/each}
    </select>
  </div>
  <label class="btn">
    <input class="sr-only" type="file" accept=".pdf,.jpg,.jpeg,.png" multiple disabled={membaca} onchange={(e) => unggah(e, jenisDipilih)} />
    <Icon name="upload" size={15} /> {membaca ? 'Membaca berkas…' : 'Pilih berkas'}
  </label>
  <span class="field__hint">PDF, JPG, atau PNG, maksimal 5 MB per berkas.</span>
</div>

{#if dokumen.length}
  <ul class="berkas" aria-label="Dokumen terlampir">
    {#each dokumen as d (d.id)}
      <li>
        <Icon name="file" size={17} />
        <div class="grow">
          <div class="berkas__nama">{d.nama}</div>
          <div class="field__hint">{JENIS_DOKUMEN_LABEL[d.jenis]}{d.ukuran ? ` · ${formatBytes(d.ukuran)}` : ''}</div>
        </div>
        <button type="button" class="btn btn--icon btn--sm btn--danger-ghost" title="Hapus dokumen" aria-label={`Hapus dokumen ${d.nama}`} onclick={() => hapus(d.id)}>
          <Icon name="trash" size={14} />
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  ul { list-style: none; margin: 0; padding: 0; }
  .anjuran ul { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 8px; margin-top: 8px; }
  .pilih { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 12px; border: 1px dashed var(--border-strong); border-radius: 8px; cursor: pointer; }
  .pilih.ada { border-style: solid; }
  .pilih:hover { background: var(--surface-2); }
  .pilih:focus-within, .btn:focus-within { outline: 2px solid var(--brand); outline-offset: 2px; }
  .pilih span:first-of-type { flex: 1 1 auto; }
  .pilih__aksi { font-size: 12px; font-weight: 600; color: var(--brand); }
  .lain { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 10px; margin-top: 16px; }
  .lain .field { min-width: 220px; }
  .berkas { margin-top: 16px; border-top: 1px solid var(--border); }
  .berkas li { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--border); }
  .berkas__nama { overflow-wrap: anywhere; }
</style>

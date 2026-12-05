<script lang="ts">
  import { api } from '$lib/api'
  import { KOLOM_IMPOR, type BarisImpor, type JenisImpor } from '$lib/impor'
  import { toast } from '$lib/stores/toast.svelte'
  import Modal from './Modal.svelte'
  import ImporCsv from './ImporCsv.svelte'

  let { jenis, namaSkpd, onclose, onselesai }: {
    jenis: JenisImpor
    namaSkpd: string[]
    onclose: () => void
    onselesai: () => void
  } = $props()

  let baris = $state<BarisImpor[]>([])
  let galat = $state('')
  let menyimpan = $state(false)
  const label = $derived(KOLOM_IMPOR[jenis].label)

  const impor = async () => {
    menyimpan = true
    galat = ''
    try {
      const hasil = await api.master.impor(jenis, $state.snapshot(baris))
      toast.success(`Impor ${label}: ${hasil.ditambahkan} ditambahkan, ${hasil.diperbarui} diperbarui.`)
      onselesai()
      onclose()
    } catch (err) {
      const e = err as { detail?: string; messageForUser?: string }
      galat = e.detail || e.messageForUser || 'Impor gagal.'
    } finally {
      menyimpan = false
    }
  }
</script>

<Modal open title="Impor {label}" subtitle="Data yang sudah ada diperbarui, sisanya ditambahkan." onclose={() => !menyimpan && onclose()}>
  <ImporCsv {jenis} {namaSkpd} onbaca={(b) => { baris = b; galat = '' }} />
  {#if baris.length}<p class="mt-8" role="status">{baris.length} baris siap diimpor.</p>{/if}
  {#if galat}<div class="note note--danger mt-8" role="alert">{galat}</div>{/if}
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={menyimpan}>Batal</button>
    <button class="btn btn--primary" onclick={impor} disabled={menyimpan || !baris.length}>
      {menyimpan ? 'Mengimpor…' : 'Impor data'}
    </button>
  {/snippet}
</Modal>

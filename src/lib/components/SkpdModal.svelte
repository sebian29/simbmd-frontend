<script lang="ts">
  import { untrack } from 'svelte'
  import { api } from '$lib/api'
  import type { Skpd } from '$lib/types'
  import { toast } from '$lib/stores/toast.svelte'
  import Modal from './Modal.svelte'

  let { skpd, onclose, onselesai }: { skpd: Skpd; onclose: () => void; onselesai: () => void } = $props()

  let isi = $state(untrack(() => ({
    kepala: skpd.kepala,
    pengurusBarang: skpd.pengurusBarang,
    alamat: skpd.alamat ?? '',
    telepon: skpd.telepon ?? '',
  })))
  let galat = $state('')
  let menyimpan = $state(false)

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    menyimpan = true
    galat = ''
    try {
      await api.master.updateSkpd(skpd.id, $state.snapshot(isi))
      toast.success(`Data kantor ${skpd.nama} tersimpan.`)
      onselesai()
      onclose()
    } catch (err) {
      galat = (err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan.'
    } finally {
      menyimpan = false
    }
  }
</script>

<Modal open title="Ubah data kantor" subtitle={skpd.nama} onclose={() => !menyimpan && onclose()}>
  <form id="skpd-ubah" class="form-grid" onsubmit={simpan}>
    <div class="field span-2">
      <label class="field__label" for="su-alamat">Alamat kantor</label>
      <input id="su-alamat" class="input" bind:value={isi.alamat} />
      <span class="field__hint">Dipakai pada kop SKPD. Kosongkan untuk memakai alamat daerah.</span>
    </div>
    <div class="field">
      <label class="field__label" for="su-telepon">Telepon</label>
      <input id="su-telepon" class="input" type="tel" bind:value={isi.telepon} />
    </div>
    <div class="field">
      <label class="field__label" for="su-kepala">Kepala</label>
      <input id="su-kepala" class="input" bind:value={isi.kepala} />
    </div>
    <div class="field span-2">
      <label class="field__label" for="su-pengurus">Pengurus barang</label>
      <input id="su-pengurus" class="input" bind:value={isi.pengurusBarang} />
    </div>
  </form>
  {#if galat}<div class="note note--danger mt-8" role="alert">{galat}</div>{/if}
  {#snippet footer()}
    <button class="btn" onclick={onclose} disabled={menyimpan}>Batal</button>
    <button class="btn btn--primary" type="submit" form="skpd-ubah" disabled={menyimpan}>
      {menyimpan ? 'Menyimpan…' : 'Simpan data kantor'}
    </button>
  {/snippet}
</Modal>

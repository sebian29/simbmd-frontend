<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { instansi } from '$lib/stores/instansi.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { galatPejabat, galatProfil, galatTahunAnggaran, type PengaturanInstansi } from '$lib/setup'
  import InstansiFields from './InstansiFields.svelte'
  import PejabatFields from './PejabatFields.svelte'
  import KopSurat from './KopSurat.svelte'

  let isi = $state<PengaturanInstansi>()
  let galatMuat = $state('')
  let galat = $state<string[]>([])
  let menyimpan = $state(false)

  const pesan = (err: unknown) => (err as { messageForUser?: string }).messageForUser ?? 'Permintaan gagal. Coba lagi.'

  const muat = async () => {
    galatMuat = ''
    try {
      isi = await api.settings.instansi()
    } catch (err) {
      galatMuat = pesan(err)
    }
  }

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!isi || menyimpan) return
    galat = [...galatProfil(isi.instansi), ...galatPejabat(isi.pejabat), ...galatTahunAnggaran(Number(isi.tahunAnggaran))]
    if (galat.length) return
    menyimpan = true
    try {
      isi = await api.settings.saveInstansi($state.snapshot(isi))
      instansi.terapkan({ selesai: true, instansi: $state.snapshot(isi.instansi), tahunAnggaran: isi.tahunAnggaran })
      toast.success('Identitas instansi tersimpan.')
    } catch (err) {
      galat = [pesan(err)]
    } finally {
      menyimpan = false
    }
  }

  onMount(muat)
</script>

<div class="card mb-16">
  <div class="card__head">
    <div>
      <div class="card__title">Identitas Instansi</div>
      <div class="card__sub">Dipakai pada kop laporan, tanda tangan, dan label aset</div>
    </div>
  </div>
  <div class="card__body">
    {#if galatMuat}
      <div class="note note--danger" role="alert">{galatMuat}</div>
      <button class="btn mt-8" onclick={muat}>Muat ulang</button>
    {:else if !isi}
      <p class="text-muted" role="status">Memuat identitas instansi…</p>
    {:else}
      <form onsubmit={simpan} novalidate>
        <InstansiFields bind:profil={isi.instansi} id="cfg-instansi" />
        <h3 class="section-title mt-24">Pratinjau kop</h3>
        <div class="kertas"><KopSurat profil={isi.instansi} /></div>
        <h3 class="section-title mt-24">Pejabat</h3>
        <PejabatFields bind:pejabat={isi.pejabat} id="cfg-pejabat" />
        <div class="field mt-16">
          <label class="field__label" for="cfg-tahun">Tahun anggaran berjalan <span class="req">*</span></label>
          <input id="cfg-tahun" class="input" type="number" bind:value={isi.tahunAnggaran} />
        </div>
        {#if galat.length}
          <div class="note note--danger mt-16" role="alert">
            <ul>{#each galat as g (g)}<li>{g}</li>{/each}</ul>
          </div>
        {/if}
        <button class="btn btn--primary mt-16" type="submit" disabled={menyimpan}>
          {menyimpan ? 'Menyimpan…' : 'Simpan identitas'}
        </button>
      </form>
    {/if}
  </div>
</div>

<style>
  .kertas { background: #fff; border: 1px solid var(--border); border-radius: var(--radius); padding: 16px; }
</style>

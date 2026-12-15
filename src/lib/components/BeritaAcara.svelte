<script module lang="ts">
  // Panel di dialog dan di halaman detail ikut memuat ulang setelah salah satunya mengunggah.
  let versi = $state(0)
</script>

<script lang="ts">
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { Disposal } from '$lib/types'
  import { allowedActions } from '$lib/workflow'
  import { formatDate } from '$lib/utils/format'
  import Icon from './Icon.svelte'

  let {
    id,
    bingkai = false,
    onlengkap,
  }: {
    id: string
    /** Tampil sebagai kartu di halaman detail. */
    bingkai?: boolean
    /** `true` bila usulan boleh diselesaikan: bukan pemusnahan, atau berita acaranya sudah ada. */
    onlengkap?: (lengkap: boolean) => void
  } = $props()

  const MAKS_BYTE = 5 * 1024 * 1024
  const TIPE = ['application/pdf', 'image/jpeg', 'image/png']

  let usulan = $state<Disposal | null>(null)
  let muatGagal = $state(false)
  let ganti = $state(false)
  let nomor = $state('')
  let tanggal = $state('')
  let berkas = $state<File | null>(null)
  let galat = $state('')
  let mengunggah = $state(false)

  const terima = (d: Disposal) => {
    usulan = d
    onlengkap?.(d.cara !== 'PEMUSNAHAN' || Boolean(d.beritaAcara))
  }

  const muat = async () => {
    muatGagal = false
    try {
      terima(await api.disposal.get(id))
    } catch {
      muatGagal = true
    }
  }

  $effect(() => {
    void versi
    void id
    void muat()
  })

  const boleh = $derived(
    Boolean(usulan) &&
      allowedActions(auth.user?.role, {
        module: 'PENGHAPUSAN',
        status: usulan!.status,
        recordSkpd: usulan!.skpdNama,
        userSkpd: auth.user?.skpdNama,
      }).includes('SELESAIKAN'),
  )
  const tampilIsian = $derived(boleh && (!usulan?.beritaAcara || ganti))

  const pilihBerkas = (event: Event & { currentTarget: HTMLInputElement }) => {
    const file = event.currentTarget.files?.[0] ?? null
    galat = ''
    berkas = null
    if (!file) return
    if (!TIPE.includes(file.type)) galat = 'Berkas harus PDF, JPG, atau PNG.'
    else if (file.size > MAKS_BYTE) galat = 'Ukuran berkas maksimal 5 MB.'
    else berkas = file
    if (galat) event.currentTarget.value = ''
  }

  const baca = (file: File): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result ?? ''))
      reader.onerror = () => reject(new Error('Gagal membaca berkas.'))
      reader.readAsDataURL(file)
    })

  const unggah = async () => {
    if (mengunggah) return
    if (!nomor.trim() || !tanggal || !berkas) {
      galat = 'Isi nomor, tanggal, dan pilih berkas berita acara.'
      return
    }
    mengunggah = true
    galat = ''
    try {
      terima(
        await api.disposal.unggahBeritaAcara(id, {
          nomor: nomor.trim(),
          tanggal,
          nama: berkas.name,
          url: await baca(berkas),
          ukuran: berkas.size,
        }),
      )
      ganti = false
      berkas = null
      versi += 1
      toast.success('Berita acara pemusnahan tersimpan.')
    } catch (err) {
      galat = (err as { messageForUser?: string; message?: string }).messageForUser
        ?? (err as Error).message
        ?? 'Gagal mengunggah berita acara.'
    } finally {
      mengunggah = false
    }
  }
</script>

{#if muatGagal}
  <div class="note note--danger mt-16">
    <Icon name="alert" /><div class="grow">Data berita acara gagal dimuat.</div>
    <button type="button" class="btn btn--sm" onclick={muat}>Coba lagi</button>
  </div>
{:else if usulan?.cara === 'PEMUSNAHAN'}
  <section class="ba" class:card={bingkai} class:card__body={bingkai} class:mb-16={bingkai} class:mt-16={!bingkai} aria-label="Berita acara pemusnahan">
    <h3>Berita acara pemusnahan</h3>

    {#if usulan.beritaAcara && !ganti}
      <p>
        <strong>{usulan.beritaAcara.nomor}</strong>, tanggal {formatDate(usulan.beritaAcara.tanggal)}
      </p>
      <div class="row gap-8 row--wrap">
        <a class="btn btn--sm" href={usulan.beritaAcara.url} download={usulan.beritaAcara.nama}>
          <Icon name="file" size={14} /> Unduh {usulan.beritaAcara.nama}
        </a>
        {#if boleh}
          <button type="button" class="btn btn--ghost btn--sm" onclick={() => (ganti = true)}>Ganti berkas</button>
        {/if}
      </div>
    {:else if !tampilIsian}
      <p class="text-sm text-muted">
        {usulan.status === 'SELESAI'
          ? 'Berita acara tidak tercatat pada usulan lama ini.'
          : usulan.status === 'DISETUJUI'
            ? 'Belum diunggah. Pengurus Barang atau Admin BMD perlu mengunggahnya sebelum usulan diselesaikan.'
            : 'Diunggah setelah usulan disetujui dan pemusnahan dilaksanakan.'}
      </p>
    {/if}

    {#if tampilIsian}
      <p class="text-sm text-muted">Wajib diunggah sebelum usulan bisa diselesaikan.</p>
      <div class="form-grid">
        <div class="field">
          <label class="field__label" for={`ba-nomor-${bingkai}`}>Nomor berita acara <span class="req">*</span></label>
          <input id={`ba-nomor-${bingkai}`} class="input" bind:value={nomor} />
        </div>
        <div class="field">
          <label class="field__label" for={`ba-tanggal-${bingkai}`}>Tanggal <span class="req">*</span></label>
          <input id={`ba-tanggal-${bingkai}`} type="date" class="input" bind:value={tanggal} />
        </div>
        <div class="field span-2">
          <label class="field__label" for={`ba-berkas-${bingkai}`}>Berkas <span class="req">*</span></label>
          <input id={`ba-berkas-${bingkai}`} type="file" class="input" accept={TIPE.join(',')} onchange={pilihBerkas} />
          <span class="field__hint">PDF, JPG, atau PNG, maksimal 5 MB.</span>
        </div>
      </div>
      {#if galat}<span class="field__error" role="alert">{galat}</span>{/if}
      <div class="row gap-8 row--wrap">
        <button type="button" class="btn btn--primary btn--sm" onclick={unggah} disabled={mengunggah}>
          {mengunggah ? 'Mengunggah…' : 'Unggah berita acara'}
        </button>
        {#if ganti}
          <button type="button" class="btn btn--ghost btn--sm" onclick={() => (ganti = false)}>Batal ganti</button>
        {/if}
      </div>
    {/if}
  </section>
{/if}

<style>
  .ba { display: flex; flex-direction: column; gap: 10px; }
  h3 { margin: 0; font-size: 13.5px; font-weight: 650; }
  p { margin: 0; overflow-wrap: anywhere; }
  .req { color: var(--danger); }
</style>

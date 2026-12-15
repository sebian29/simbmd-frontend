<script lang="ts">
  import { api } from '$lib/api'
  import { rapikanKodeUnit } from '$lib/organisasi'
  import { KOLOM_IMPOR, UKURAN_BATCH, type BarisImpor, type JenisImpor, type JenisReferensi } from '$lib/impor'
  import { hitungPerLevel, siapkanKodefikasi } from '$lib/kodefikasi-impor'
  import { kirimBertahap, persen, sisaMs, teksSisa, teksUkuran, type KemajuanBatch } from '$lib/impor-batch'
  import { unduhGalat } from '$lib/impor-berkas'
  import { KODEFIKASI_LEVEL_LABEL } from '$lib/types'
  import { toast } from '$lib/stores/toast.svelte'
  import Modal from './Modal.svelte'
  import ImporCsv from './ImporCsv.svelte'

  let { jenis, rujukan = [], onclose, onselesai }: {
    jenis: JenisImpor
    rujukan?: string[]
    onclose: () => void
    onselesai: () => void
  } = $props()

  type Tahap = 'pilih' | 'jalan' | 'selesai'
  type Langkah = 'memeriksa' | 'menyimpan'

  let baris = $state<BarisImpor[]>([])
  let info = $state<{ nama: string; ukuran: number } | null>(null)
  let tahap = $state<Tahap>('pilih')
  let langkah = $state<Langkah>('menyimpan')
  let selesai = $state(0)
  let total = $state(0)
  let mulai = $state(0)
  let sekarang = $state(Date.now())
  let hitung = $state({ ditambahkan: 0, diperbarui: 0 })
  let ditolak = $state<string[]>([])
  let dihentikan = $state(false)
  let galat = $state('')
  let kontrol: AbortController | null = null
  let menghentikan = $state(false)

  const label = $derived(KOLOM_IMPOR[jenis].label)
  const bertahap = $derived(jenis !== 'kodefikasi')
  const jumlahLangkah = $derived(bertahap ? 2 : 1)
  const nomorLangkah = $derived(bertahap && langkah === 'menyimpan' ? 2 : 1)
  const kolomPratinjau = $derived([...KOLOM_IMPOR[jenis].wajib, ...KOLOM_IMPOR[jenis].pilihan].filter((k) => baris.some((b) => b[k])))
  const perLevel = $derived(jenis === 'kodefikasi' && baris.length ? hitungPerLevel(siapkanKodefikasi(baris).baris) : [])
  const persenJalan = $derived(persen(selesai, total))
  const sisa = $derived(sisaMs(mulai, selesai, total, sekarang))
  const berjalan = $derived(tahap === 'jalan')

  // Sisa waktu terus berjalan walau satu batch lambat.
  $effect(() => {
    if (!berjalan) return
    const t = setInterval(() => (sekarang = Date.now()), 1000)
    return () => clearInterval(t)
  })

  const bacaGalat = (err: unknown): string => {
    const e = err as { detail?: string; messageForUser?: string; title?: string; message?: string }
    return e.detail || e.messageForUser || e.title || e.message || 'Permintaan gagal.'
  }

  const mulaiLangkah = (l: Langkah, jumlah: number) => {
    langkah = l
    selesai = 0
    total = jumlah
    mulai = Date.now()
    sekarang = mulai
  }

  const kemajuan = (k: KemajuanBatch<unknown>) => {
    selesai = k.baris
    sekarang = Date.now()
  }

  const rentang = (awal: number, jumlah: number) => `${awal + 2}–${awal + jumlah + 1}`

  const simpanReferensi = async (sinyal: AbortSignal) => {
    const mentah = $state.snapshot(baris)
    // Induk harus tersimpan lebih dulu, juga bila berkas dipecah ke beberapa batch.
    const data = jenis === 'skpd'
      ? [...mentah].sort((a, b) => rapikanKodeUnit(a.kode).localeCompare(rapikanKodeUnit(b.kode)))
      : mentah
    const j = jenis as JenisReferensi
    mulaiLangkah('memeriksa', data.length)
    const periksa = await kirimBertahap(
      data,
      UKURAN_BATCH,
      (b, awal) =>
        api.master.impor(j, b, true).catch((err) => {
          throw new Error(`Baris ${rentang(awal, b.length)}: ${bacaGalat(err)} Tidak ada data yang disimpan.`)
        }),
      { sinyal, onBatch: kemajuan },
    )
    if (periksa.dihentikan) {
      dihentikan = true
      return
    }

    mulaiLangkah('menyimpan', data.length)
    let tersimpan = 0
    const simpan = await kirimBertahap(
      data,
      UKURAN_BATCH,
      (b, awal) =>
        api.master.impor(j, b).then(
          (r) => {
            hitung = { ditambahkan: hitung.ditambahkan + r.ditambahkan, diperbarui: hitung.diperbarui + r.diperbarui }
            tersimpan += b.length
            return r
          },
          (err) => {
            throw new Error(
              `Berhenti pada baris ${rentang(awal, b.length)}: ${bacaGalat(err)} ${tersimpan.toLocaleString('id-ID')} baris sebelumnya sudah tersimpan. Impor ulang berkas yang sama untuk melanjutkan; baris yang sudah tersimpan hanya diperbarui.`,
            )
          },
        ),
      { sinyal, onBatch: kemajuan },
    )
    dihentikan = simpan.dihentikan
  }

  const simpanKodefikasi = async (sinyal: AbortSignal) => {
    const { baris: data } = siapkanKodefikasi($state.snapshot(baris))
    mulaiLangkah('menyimpan', data.length)
    let tersimpan = 0
    const hasil = await kirimBertahap(
      data,
      UKURAN_BATCH,
      (b, awal) =>
        api.kodefikasi.import(b.map(({ nomorBaris: _, ...kirim }) => kirim)).then(
          (r) => {
            hitung = { ditambahkan: hitung.ditambahkan + r.ditambahkan, diperbarui: hitung.diperbarui + r.diperbarui }
            for (const g of r.galat ?? []) ditolak.push(`Baris ${b[g.indeks]?.nomorBaris ?? awal + g.indeks + 2}: ${g.pesan}`)
            tersimpan += b.length
            return r
          },
          (err) => {
            throw new Error(
              `Berhenti pada ${b.length} kode berikutnya: ${bacaGalat(err)} ${tersimpan.toLocaleString('id-ID')} kode sebelumnya sudah diproses. Impor ulang berkas yang sama untuk melanjutkan; kode yang sudah ada hanya diperbarui.`,
            )
          },
        ),
      { sinyal, onBatch: kemajuan },
    )
    dihentikan = hasil.dihentikan
  }

  const impor = async () => {
    kontrol = new AbortController()
    menghentikan = false
    tahap = 'jalan'
    galat = ''
    dihentikan = false
    ditolak = []
    hitung = { ditambahkan: 0, diperbarui: 0 }
    try {
      await (bertahap ? simpanReferensi : simpanKodefikasi)(kontrol.signal)
      if (!dihentikan && !ditolak.length) toast.success(`Impor ${label}: ${hitung.ditambahkan} ditambahkan, ${hitung.diperbarui} diperbarui.`)
    } catch (err) {
      galat = bacaGalat(err)
    } finally {
      kontrol = null
      tahap = 'selesai'
      if (hitung.ditambahkan || hitung.diperbarui) onselesai()
    }
  }

  const hentikan = () => {
    menghentikan = true
    kontrol?.abort()
  }

  const tutup = () => {
    if (!berjalan) onclose()
  }
</script>

<Modal
  open
  wide
  title="Impor {label}"
  subtitle={bertahap ? 'Data yang sudah ada diperbarui, sisanya ditambahkan.' : 'Kode yang sudah ada diperbarui, kode baru ditambahkan. Induk diproses lebih dulu.'}
  onclose={tutup}
>
  {#if tahap === 'pilih'}
    <ImporCsv {jenis} {rujukan} onbaca={(b, i) => { baris = b; info = i ?? null }} />
    {#if baris.length}
      <div class="mt-8" role="status">
        <strong>{baris.length.toLocaleString('id-ID')} baris siap diimpor.</strong>
        {#if perLevel.length}
          <div class="row gap-8 row--wrap mt-8">
            {#each perLevel as l (l.level)}
              <span class="badge badge--outline badge--sm">{KODEFIKASI_LEVEL_LABEL[l.level]}: {l.jumlah.toLocaleString('id-ID')}</span>
            {/each}
          </div>
        {/if}
      </div>
      <div class="table-wrap mt-8">
        <table class="table pratinjau">
          <caption class="text-xs text-muted">Pratinjau {Math.min(5, baris.length)} baris pertama</caption>
          <thead><tr>{#each kolomPratinjau as k (k)}<th>{k}</th>{/each}</tr></thead>
          <tbody>
            {#each baris.slice(0, 5) as b, i (i)}
              <tr>{#each kolomPratinjau as k (k)}<td><div class="truncate" style="max-width:180px">{b[k]}</div></td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="text-sm text-muted mt-8">
        {#if bertahap}
          Diimpor per {UKURAN_BATCH} baris. Seluruh berkas diperiksa server lebih dulu, baru disimpan, jadi berkas yang bermasalah tidak menyimpan sebagian.
        {:else}
          Diimpor per {UKURAN_BATCH} baris. Kode yang ditolak (misalnya induk belum ada) dilaporkan setelah selesai, kode lain tetap tersimpan.
        {/if}
      </p>
    {/if}
  {:else if tahap === 'jalan'}
    <div role="status" aria-live="polite">
      <div class="row row--between gap-8">
        <strong>
          {#if jumlahLangkah > 1}Langkah {nomorLangkah} dari {jumlahLangkah}: {/if}{langkah === 'memeriksa' ? 'Memeriksa ke server' : 'Menyimpan data'}
        </strong>
        <span class="text-sm nowrap">{persenJalan}%</span>
      </div>
      <div class="progress mt-8" role="progressbar" aria-label="Kemajuan impor" aria-valuemin="0" aria-valuemax="100" aria-valuenow={persenJalan}>
        <div class="progress__bar" style="width:{persenJalan}%"></div>
      </div>
      <p class="text-sm mt-8">
        {selesai.toLocaleString('id-ID')} dari {total.toLocaleString('id-ID')} baris{#if sisa !== null && selesai < total}, {teksSisa(sisa)}{/if}.
      </p>
      {#if langkah === 'menyimpan'}
        <p class="text-sm text-muted">
          {hitung.ditambahkan.toLocaleString('id-ID')} ditambahkan, {hitung.diperbarui.toLocaleString('id-ID')} diperbarui{#if ditolak.length}, {ditolak.length.toLocaleString('id-ID')} ditolak{/if}.
        </p>
      {/if}
      <p class="text-sm text-muted">Jangan tutup halaman ini sampai selesai.</p>
    </div>
  {:else}
    <div role="status" aria-live="polite">
      {#if galat}
        <div class="note note--danger" role="alert"><div>{galat}</div></div>
      {:else if dihentikan}
        <div class="note note--warning">
          <div>
            Impor dihentikan{langkah === 'memeriksa' || !(hitung.ditambahkan + hitung.diperbarui) ? '. Belum ada data yang tersimpan.' : `. ${(hitung.ditambahkan + hitung.diperbarui).toLocaleString('id-ID')} baris sudah tersimpan; impor ulang berkas yang sama untuk melanjutkan, baris yang sudah ada hanya diperbarui.`}
          </div>
        </div>
      {:else}
        <div class="note"><div><strong>Impor selesai.</strong></div></div>
      {/if}
      {#if langkah === 'menyimpan' || hitung.ditambahkan || hitung.diperbarui}
        <p class="mt-8">
          {hitung.ditambahkan.toLocaleString('id-ID')} ditambahkan, {hitung.diperbarui.toLocaleString('id-ID')} diperbarui{#if ditolak.length}, {ditolak.length.toLocaleString('id-ID')} ditolak{/if}.
        </p>
      {/if}
      {#if ditolak.length}
        <div class="note note--warning mt-8" role="alert">
          <div class="galat">
            <strong>Baris yang ditolak server</strong>
            <ul>{#each ditolak.slice(0, 8) as g (g)}<li>{g}</li>{/each}</ul>
            {#if ditolak.length > 8}<span>dan {ditolak.length - 8} lainnya.</span>{/if}
            <button class="btn btn--sm" type="button" onclick={() => unduhGalat(ditolak, `baris-ditolak-${jenis}.csv`)}>Unduh semua baris ditolak</button>
          </div>
        </div>
      {/if}
      {#if info}<p class="text-xs text-muted mt-8">{info.nama} ({teksUkuran(info.ukuran)})</p>{/if}
    </div>
  {/if}
  {#snippet footer()}
    {#if tahap === 'pilih'}
      <button class="btn" onclick={onclose}>Batal</button>
      <button class="btn btn--primary" onclick={impor} disabled={!baris.length}>Impor data</button>
    {:else if tahap === 'jalan'}
      <button class="btn" onclick={hentikan} disabled={menghentikan}>
        {menghentikan ? 'Menghentikan setelah batch ini…' : 'Hentikan'}
      </button>
    {:else}
      <button class="btn btn--primary" onclick={onclose}>Tutup</button>
    {/if}
  {/snippet}
</Modal>

<style>
  ul { margin: 4px 0 0; padding-left: 16px; }
  .galat { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; }
  .pratinjau caption { text-align: left; padding: 4px 0; }
</style>

<script lang="ts">
  import { onDestroy, onMount } from 'svelte'
  import { api } from '$lib/api'
  import { toast } from '$lib/stores/toast.svelte'
  import { formatDateTime } from '$lib/utils/format'
  import { umurDariKodefikasi } from '$lib/umur-ekonomis'
  import {
    KODEFIKASI_LEVEL_LABEL,
    KODEFIKASI_LEVEL_ORDER,
    type AturanUmurEkonomis,
    type KodefikasiBarang,
    type KodefikasiLevel,
    type ProsesHitungUlang,
  } from '$lib/types'
  import Icon from './Icon.svelte'

  let { bolehUbah }: { bolehUbah: boolean } = $props()

  let kodefikasi = $state<KodefikasiBarang[]>([])
  let level = $state<KodefikasiLevel>('RINCIAN_OBJEK')
  let tersimpan = $state<AturanUmurEkonomis | null>(null)
  let nilai = $state<Record<string, number | null | undefined>>({})
  let proses = $state<ProsesHitungUlang | null>(null)
  let galatMuat = $state('')
  let menyimpan = $state(false)
  let sekarang = $state(Date.now())
  let pantau: ReturnType<typeof setInterval> | undefined

  const berjalan = $derived(proses?.status === 'BERJALAN')
  const batas = $derived(KODEFIKASI_LEVEL_ORDER.indexOf(level))
  const urutanKode = (a: KodefikasiBarang, b: KodefikasiBarang) => a.kode.localeCompare(b.kode, undefined, { numeric: true })
  const tampil = $derived(kodefikasi.filter((k) => KODEFIKASI_LEVEL_ORDER.indexOf(k.level) <= batas).sort(urutanKode))
  const kosong = (v: unknown) => v === null || v === undefined || v === ''
  const nilaiBersih = $derived(
    Object.fromEntries(Object.entries(nilai).filter(([, v]) => !kosong(v)).map(([id, v]) => [id, Number(v)])),
  )
  const salah = $derived(
    Object.values(nilaiBersih).some((v) => !Number.isInteger(v) || v < 0 || v > 100),
  )
  const levelBerubah = $derived(tersimpan !== null && tersimpan.level !== level)
  const persen = $derived(proses && proses.total > 0 ? Math.floor((proses.diproses / proses.total) * 100) : 100)
  const sisaDetik = $derived(
    proses?.estimasiSelesaiPada ? Math.max(0, Math.round((Date.parse(proses.estimasiSelesaiPada) - sekarang) / 1000)) : null,
  )

  const warisan = (k: KodefikasiBarang): number | null =>
    umurDariKodefikasi(k.parentId ?? undefined, kodefikasi, level, nilaiBersih, KODEFIKASI_LEVEL_ORDER)

  const teksSisa = (detik: number) =>
    detik < 60 ? `sekitar ${Math.max(1, detik)} detik lagi` : `sekitar ${Math.ceil(detik / 60)} menit lagi`

  const jamMenit = (iso: string) =>
    new Date(iso).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

  const terapkan = (aturan: AturanUmurEkonomis) => {
    tersimpan = aturan
    level = aturan.level
    nilai = { ...aturan.nilai }
    proses = aturan.proses
  }

  const hentikanPantau = () => {
    clearInterval(pantau)
    pantau = undefined
  }

  const mulaiPantau = () => {
    if (pantau) return
    pantau = setInterval(async () => {
      sekarang = Date.now()
      try {
        proses = await api.master.prosesUmurEkonomis()
      } catch {
        return // Coba lagi pada detik berikutnya; proses di server tetap berjalan.
      }
      if (proses?.status === 'BERJALAN') return
      hentikanPantau()
      if (proses?.status === 'SELESAI') toast.success(`Hitung ulang selesai. ${proses.diubah} aset berubah umur ekonomisnya.`)
      if (proses?.status === 'GAGAL') toast.error(`Hitung ulang gagal: ${proses.pesan ?? 'tanpa keterangan'}`)
    }, 1000)
  }

  onMount(async () => {
    try {
      const [aturan, daftar] = await Promise.all([api.master.umurEkonomis(), api.kodefikasi.list({ size: 500 })])
      kodefikasi = daftar.content
      terapkan(aturan)
      if (aturan.proses?.status === 'BERJALAN') mulaiPantau()
    } catch (err) {
      galatMuat = (err as { messageForUser?: string }).messageForUser ?? 'Aturan umur ekonomis gagal dimuat.'
    }
  })

  onDestroy(hentikanPantau)

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!bolehUbah || salah || berjalan) return
    menyimpan = true
    const prosesLama = proses?.id
    try {
      const aturan = await api.master.saveUmurEkonomis({ level, nilai: nilaiBersih })
      terapkan(aturan)
      sekarang = Date.now()
      if (aturan.proses && aturan.proses.id !== prosesLama) {
        toast.success('Aturan disimpan. Penyusutan dihitung ulang di latar belakang; aplikasi tetap bisa dipakai.')
        mulaiPantau()
      } else {
        toast.success('Aturan disimpan. Tidak ada perubahan yang perlu dihitung ulang.')
      }
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan aturan umur ekonomis.')
    } finally {
      menyimpan = false
    }
  }
</script>

<div class="card mb-16">
  <div class="card__head">
    <div>
      <div class="card__title">Umur Ekonomis per Kodefikasi</div>
      <div class="card__sub">Umur ekonomis aset mengikuti kode barangnya pada level yang dipilih</div>
    </div>
  </div>
  <div class="card__body">
    {#if galatMuat}
      <div class="note note--danger"><Icon name="alert" /><span>{galatMuat}</span></div>
    {:else}
      {#if proses}
        <div class="umur-proses mb-16">
          <div class="row row--between mb-8">
            <span class="strong">
              {#if proses.status === 'BERJALAN'}Menghitung ulang penyusutan
              {:else if proses.status === 'SELESAI'}Hitung ulang terakhir selesai
              {:else}Hitung ulang terakhir gagal{/if}
            </span>
            <span class="mono">{persen}%</span>
          </div>
          <div
            class="progress"
            role="progressbar"
            aria-label="Progres hitung ulang penyusutan"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={persen}
          >
            <div
              class="progress__bar"
              class:progress__bar--success={proses.status === 'SELESAI'}
              class:progress__bar--danger={proses.status === 'GAGAL'}
              style="width:{persen}%"
            ></div>
          </div>
          <p class="text-sm text-2 mt-8">
            {proses.diproses} dari {proses.total} aset diperiksa, {proses.diubah} berubah.
            {#if proses.status === 'BERJALAN'}
              {#if proses.estimasiSelesaiPada && sisaDetik !== null}
                Estimasi selesai pukul {jamMenit(proses.estimasiSelesaiPada)}, {teksSisa(sisaDetik)}.
              {:else}
                Menaksir waktu selesai…
              {/if}
              Anda bisa meninggalkan halaman ini; proses tetap berjalan.
            {:else if proses.selesaiPada}
              Selesai {formatDateTime(proses.selesaiPada)}.
            {/if}
            {#if proses.pesan}{proses.pesan}{/if}
          </p>
        </div>
      {/if}

      <form onsubmit={simpan} novalidate>
        <div class="form-grid">
          <div class="field">
            <label class="field__label" for="umur-level">Level kodefikasi penentu umur</label>
            <select id="umur-level" class="select" bind:value={level} disabled={!bolehUbah || berjalan}>
              {#each KODEFIKASI_LEVEL_ORDER as item (item)}
                <option value={item}>{KODEFIKASI_LEVEL_LABEL[item]}</option>
              {/each}
            </select>
            <span class="field__hint">Kode yang lebih rinci dari level ini mengikuti induknya. Kode tanpa nilai juga mengikuti induknya.</span>
          </div>
        </div>

        {#if levelBerubah && tersimpan}
          <div class="note mt-8">
            <Icon name="info" />
            <span>
              Level berubah dari {KODEFIKASI_LEVEL_LABEL[tersimpan.level]} ke {KODEFIKASI_LEVEL_LABEL[level]}. Nilai pada kode yang
              lebih rinci tetap disimpan tetapi tidak dipakai selama level ini berlaku.
            </span>
          </div>
        {/if}

        <div class="table-wrap mt-16 umur-tabel">
          <table class="table table--compact">
            <thead>
              <tr><th>Kode</th><th>Nama</th><th>Level</th><th style="width:150px">Umur (tahun)</th></tr>
            </thead>
            <tbody>
              {#each tampil as k (k.id)}
                {@const induk = warisan(k)}
                <tr>
                  <td class="mono">{k.kode}</td>
                  <td style="padding-left:{8 + KODEFIKASI_LEVEL_ORDER.indexOf(k.level) * 12}px">{k.nama}</td>
                  <td class="text-sm text-2">{KODEFIKASI_LEVEL_LABEL[k.level]}</td>
                  <td>
                    <input
                      class="input"
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      aria-label="Umur ekonomis {k.kode} {k.nama}"
                      placeholder={induk === null ? 'Belum diatur' : `Ikut induk: ${induk}`}
                      bind:value={nilai[k.id]}
                      disabled={!bolehUbah || berjalan}
                    />
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>

        {#if salah}<p class="field__error mt-8">Umur ekonomis berupa bilangan bulat 0 sampai 100 tahun.</p>{/if}
        <p class="text-sm text-2 mt-8">
          Setelah disimpan, umur dan sisa masa manfaat tiap aset dihitung ulang di latar belakang. Akumulasi penyusutan yang sudah
          dibukukan tidak diubah; beban tahun berjalan dan seterusnya dihitung dari nilai buku dibagi sisa masa manfaat baru.
          Tambahan masa manfaat dari pemeliharaan tetap dipertahankan.
        </p>
        {#if !bolehUbah}<p class="text-sm mt-8">Perubahan memerlukan peran Super Admin atau Admin BMD.</p>{/if}
        <div class="row gap-8" style="margin-top:12px">
          <button class="btn btn--primary" type="submit" disabled={menyimpan || !bolehUbah || salah || berjalan}>
            <Icon name="check" size={15} /> {menyimpan ? 'Menyimpan…' : 'Simpan dan hitung ulang'}
          </button>
          {#if berjalan}<span class="text-sm text-2">Aturan bisa diubah lagi setelah hitung ulang selesai.</span>{/if}
        </div>
      </form>
    {/if}
  </div>
</div>

<style>
  .umur-tabel {
    max-height: 420px;
    overflow-y: auto;
  }
  .umur-tabel input {
    max-width: 130px;
  }
</style>

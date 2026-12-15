<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { config } from '$lib/config'
  import { auth } from '$lib/stores/auth.svelte'
  import { instansi } from '$lib/stores/instansi.svelte'
  import { TINGKAT_LABEL } from '$lib/setup'
  import { RKBMD_JENIS } from '$lib/rkbmd'
  import { tabelRkbmd, type CakupanCetak } from '$lib/rkbmd-cetak'
  import { formatDate } from '$lib/utils/format'
  import type { RkbmdItem, RkbmdJenis, Skpd } from '$lib/types'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import RkbmdDokumen from '$lib/components/RkbmdDokumen.svelte'

  let usulan = $state<RkbmdItem[]>([])
  let skpdList = $state<Skpd[]>([])
  let memuat = $state(true)
  let galat = $state('')

  let jenis = $state<RkbmdJenis>('PENGADAAN')
  let skpdNama = $state('')
  let cakupan = $state<CakupanCetak>('DIAJUKAN')
  let tempat = $state('')
  let tanggal = $state(new Date().toISOString().slice(0, 10))
  let penandatangan = $state('')
  let nip = $state('')

  const muat = async () => {
    memuat = true
    galat = ''
    try {
      const [daftar, skpds] = await Promise.all([api.planning.list({ size: 1000 }), api.master.skpd()])
      usulan = daftar.content
      skpdList = skpds
      const awal = skpds.find((s) => s.nama === auth.user?.skpdNama && usulan.some((u) => u.skpdNama === s.nama))
      pilihSkpd((awal ?? skpds.find((s) => usulan.some((u) => u.skpdNama === s.nama)) ?? skpds[0])?.nama ?? '')
      tempat = instansi.profil?.ibuKota ?? ''
    } catch {
      galat = 'Gagal memuat usulan RKBMD.'
    } finally {
      memuat = false
    }
  }
  onMount(muat)

  const skpd = $derived(skpdList.find((s) => s.nama === skpdNama))

  const pilihSkpd = (nama: string) => {
    skpdNama = nama
    penandatangan = skpdList.find((s) => s.nama === nama)?.kepala ?? ''
    nip = ''
  }

  const tabel = $derived(tabelRkbmd(usulan, { jenis, skpd: skpdNama, tahun: config.tahunAnggaran, cakupan }))
  const jumlahUsulan = $derived(tabel.baris.filter((b) => !b.grup).length)

  const daerah = $derived.by((): [string, string][] => {
    const p = instansi.profil
    if (!p) return []
    const kabKota = p.tingkat === 'PROVINSI' ? '-' : `${TINGKAT_LABEL[p.tingkat]} ${p.namaDaerah}`
    const provinsi = p.tingkat === 'PROVINSI' ? p.namaDaerah : p.provinsi
    return jenis === 'PENGADAAN' || jenis === 'PEMELIHARAAN'
      ? [['PEMERINTAH PROVINSI', provinsi], ['KAB/KOTA', kabKota]]
      : [['KAB/KOTA', kabKota], ['PROVINSI', provinsi]]
  })

  const dokumen = $derived({
    tabel,
    daerah,
    tempat,
    tanggal: tanggal ? formatDate(tanggal, 'long') : '',
    jabatan: skpd ? `Kepala ${skpd.nama}` : '',
    nama: penandatangan,
    nip,
  })
</script>

<PageHeader
  title="Cetak Format RKBMD"
  subtitle={`Format pada Pengguna Barang, tahun anggaran ${config.tahunAnggaran}`}
  icon="printer"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Perencanaan', href: '#/perencanaan' }, { label: 'Cetak' }]}
>
  <a class="btn btn--ghost btn--sm" href="#/perencanaan"><Icon name="arrowLeft" size={15} /> Kembali</a>
  <button class="btn btn--primary btn--sm" disabled={memuat || Boolean(galat)} onclick={() => window.print()}>
    <Icon name="printer" size={15} /> Cetak
  </button>
</PageHeader>

{#if galat}
  <div class="note note--danger mb-16">
    <Icon name="alert" /><div class="grow">{galat}</div>
    <button class="btn btn--sm" onclick={muat}>Coba lagi</button>
  </div>
{:else if memuat}
  <div class="card card__body"><div class="skeleton" style="height:38px"></div></div>
{:else}
  <div class="card card__body mb-16 cetak-atur">
    <div class="form-grid form-grid--3">
      <div class="field">
        <label class="field__label" for="ck-jenis">Jenis usulan</label>
        <select id="ck-jenis" class="select" bind:value={jenis}>
          {#each RKBMD_JENIS as j (j.value)}<option value={j.value}>{j.label}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="ck-skpd">SKPD (Pengguna Barang)</label>
        <select id="ck-skpd" class="select" value={skpdNama} onchange={(e) => pilihSkpd(e.currentTarget.value)}>
          {#each skpdList as s (s.id)}<option value={s.nama}>{s.kode} {s.nama}</option>{/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="ck-cakupan">Usulan yang dicetak</label>
        <select id="ck-cakupan" class="select" bind:value={cakupan}>
          <option value="DIAJUKAN">Semua yang sudah diajukan</option>
          <option value="DISETUJUI">Hanya yang disetujui</option>
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="ck-tempat">Tempat tanda tangan</label>
        <input id="ck-tempat" class="input" bind:value={tempat} />
      </div>
      <div class="field">
        <label class="field__label" for="ck-tanggal">Tanggal tanda tangan</label>
        <input id="ck-tanggal" type="date" class="input" bind:value={tanggal} />
      </div>
      <div class="field">
        <label class="field__label" for="ck-nama">Nama penandatangan</label>
        <input id="ck-nama" class="input" bind:value={penandatangan} />
      </div>
      <div class="field">
        <label class="field__label" for="ck-nip">NIP penandatangan</label>
        <input id="ck-nip" class="input mono" inputmode="numeric" bind:value={nip} />
        <span class="field__hint">Kosongkan untuk ditulis tangan.</span>
      </div>
    </div>
    <p class="text-sm text-muted" aria-live="polite">
      {jumlahUsulan} usulan masuk ke format ini. Usulan draft dan ditolak tidak dicetak.
    </p>
  </div>

  <div class="cetak-kertas">
    <div class="cetak-kertas__isi"><RkbmdDokumen {...dokumen} /></div>
  </div>
  <div class="cetak-saja" aria-hidden="true"><RkbmdDokumen {...dokumen} /></div>
{/if}

<style>
  .cetak-kertas {
    overflow: auto;
    padding: 16px;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface-3);
  }
  .cetak-kertas__isi {
    min-width: 1040px;
  }
  .cetak-saja {
    display: none;
  }
  @media print {
    .cetak-atur,
    .cetak-kertas {
      display: none !important;
    }
    .cetak-saja {
      display: block;
    }
  }
</style>

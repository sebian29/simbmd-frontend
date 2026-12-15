<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import type { Kondisi, RoomInventoryDetail } from '$lib/types'
  import { formatDate, formatNominal, formatNumber, formatRupiah } from '$lib/utils/format'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import KopSurat from '$lib/components/KopSurat.svelte'
  import Pagination from '$lib/components/Pagination.svelte'
  import { instansi } from '$lib/stores/instansi.svelte'
  import type { Skpd } from '$lib/types'

  let { id, onback }: { id: string; onback: () => void } = $props()

  let kir = $state<RoomInventoryDetail | null>(null)
  let galat = $state('')
  let memuat = $state(true)
  let skpd = $state<Skpd>()
  const titik = '................................'

  const SINGKAT: Record<Kondisi, string> = { BAIK: 'B', RUSAK_RINGAN: 'KB', RUSAK_BERAT: 'RB' }

  const muat = async () => {
    memuat = true
    galat = ''
    try {
      kir = await api.inventory.room(id)
      // Tanpa data SKPD, nama penanda tangan dikosongkan untuk ditulis tangan.
      skpd = await api.master.skpd().then((daftar) => daftar.find((s) => s.id === kir?.skpdId), () => undefined)
    } catch (err) {
      galat = (err as { messageForUser?: string }).messageForUser ?? 'KIR gagal dimuat.'
    } finally {
      memuat = false
    }
  }

  onMount(muat)

  const NAMA_KONDISI: Record<Kondisi, string> = { BAIK: 'Baik', RUSAK_RINGAN: 'Rusak Ringan', RUSAK_BERAT: 'Rusak Berat' }

  let cari = $state('')
  let kondisi = $state<'' | Kondisi>('')
  let halaman = $state(0)
  let ukuranHalaman = $state(10)

  const tersaring = $derived.by(() => {
    const teks = cari.trim().toLowerCase()
    return (kir?.items ?? []).filter(
      (i) =>
        (!kondisi || i.kondisi === kondisi) &&
        (!teks || [i.nama, i.merkTipe, i.kodeRekening, i.kodeRegister].some((v) => v?.toLowerCase().includes(teks))),
    )
  })
  const tampil = $derived(tersaring.slice(halaman * ukuranHalaman, (halaman + 1) * ukuranHalaman))

  const jumlahPerKondisi = $derived(
    (['BAIK', 'RUSAK_RINGAN', 'RUSAK_BERAT'] as Kondisi[]).map((k) => ({
      kondisi: k,
      jumlah: kir?.items.filter((i) => i.kondisi === k).length ?? 0,
    })),
  )
</script>

<div class="row row--between gap-8 row--wrap mb-16">
  <button class="btn btn--sm" onclick={onback}><Icon name="arrowLeft" size={15} /> Kembali ke daftar</button>
  {#if kir}
    <button class="btn btn--sm" onclick={() => window.print()}><Icon name="printer" size={15} /> Cetak KIR</button>
  {/if}
</div>

{#if galat}
  <div class="note note--danger" role="alert">
    <Icon name="alert" /><div class="grow">{galat}</div>
    <button class="btn btn--sm" onclick={muat}>Coba lagi</button>
  </div>
{:else if memuat || !kir}
  <p role="status">Memuat kartu inventaris…</p>
{:else}
  <div class="card layar mb-16">
    <div class="card__head">
      <div>
        <h2 class="card__title">{kir.ruangan}</h2>
        <div class="text-sm text-muted">{kir.skpdNama} · {kir.lokasiNama}</div>
      </div>
      <StatusBadge status={kir.status} size="sm" />
    </div>
    <dl class="angka-ringkas">
      <div><dt>Barang</dt><dd>{formatNumber(kir.jumlahItem)} unit</dd></div>
      <div><dt>Nilai buku</dt><dd>{formatRupiah(kir.nilai)}</dd></div>
      <div><dt>Penanggung jawab</dt><dd>{kir.penanggungJawab}</dd></div>
      <div><dt>Opname terakhir</dt><dd>{kir.terakhirOpname ? formatDate(kir.terakhirOpname) : 'Belum pernah'}</dd></div>
    </dl>
  </div>

  <div class="card layar">
    <div class="saring">
      <div class="input-group saring__cari">
        <Icon name="search" />
        <input class="input" placeholder="Cari nama, merk, kode, atau register" aria-label="Cari barang di ruangan ini" bind:value={cari} oninput={() => (halaman = 0)} />
      </div>
      <div class="saring__kondisi" role="group" aria-label="Saring menurut kondisi">
        <button type="button" class="btn btn--sm" class:btn--primary={!kondisi} aria-pressed={!kondisi} onclick={() => { kondisi = ''; halaman = 0 }}>
          Semua {formatNumber(kir.items.length)}
        </button>
        {#each jumlahPerKondisi as k (k.kondisi)}
          <button type="button" class="btn btn--sm" class:btn--primary={kondisi === k.kondisi} aria-pressed={kondisi === k.kondisi} onclick={() => { kondisi = k.kondisi; halaman = 0 }}>
            {NAMA_KONDISI[k.kondisi]} {formatNumber(k.jumlah)}
          </button>
        {/each}
      </div>
    </div>

    <div class="table-wrap barang">
      <table class="table">
        <thead>
          <tr>
            <th scope="col" class="nomor">No</th>
            <th scope="col">Barang</th>
            <th scope="col">Kode Barang dan Register</th>
            <th scope="col">Tahun</th>
            <th scope="col" class="text-right">Harga Perolehan</th>
            <th scope="col">Kondisi</th>
            <th scope="col">Keterangan</th>
          </tr>
        </thead>
        <tbody>
          {#each tampil as item, i (item.assetId)}
            <tr>
              <td data-label="No" class="nomor">{halaman * ukuranHalaman + i + 1}</td>
              <td data-label="Barang">
                <a class="barang__nama" href={`#/aset/${item.assetId}`}>{item.nama}</a>
                <span class="sub">{[item.merkTipe, item.ukuran, item.bahan].filter(Boolean).join(' · ') || 'Merk dan ukuran belum diisi'}</span>
              </td>
              <td data-label="Kode barang dan register">
                <span class="mono">{item.kodeRekening ?? '-'}</span>
                <span class="sub mono" title={item.kodeRegister}>{registerRingkas(item.kodeRegister)}</span>
              </td>
              <td data-label="Tahun">{item.tahunPerolehan}</td>
              <td data-label="Harga perolehan" class="text-right nowrap">{formatRupiah(item.nilaiPerolehan)}</td>
              <td data-label="Kondisi"><StatusBadge status={item.kondisi} size="sm" /></td>
              <td data-label="Keterangan">
                {#if item.opnameTidakDitemukan}
                  <span class="badge badge--danger badge--sm">Tidak ditemukan saat opname</span>
                {:else if item.opnameTerakhir}
                  Opname {formatDate(item.opnameTerakhir)}
                {:else}
                  <span class="text-muted">Belum diopname</span>
                {/if}
              </td>
            </tr>
          {:else}
            <tr>
              <td colspan="7">
                <div class="empty">
                  <div class="empty__title">{kir.items.length ? 'Tidak ada barang yang cocok' : 'Ruangan ini belum punya barang'}</div>
                  <div class="empty__desc">{kir.items.length ? 'Ubah kata pencarian atau pilih kondisi Semua.' : 'Barang muncul setelah ruangannya diisi pada data aset.'}</div>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>

    <Pagination page={halaman} size={ukuranHalaman} total={tersaring.length} onchange={(p) => (halaman = p)} onsize={(n) => { ukuranHalaman = n; halaman = 0 }} />
  </div>

  <div class="cetak">
    {#if instansi.profil}
      <KopSurat profil={instansi.profil} unit={kir.skpdNama} unitAlamat={skpd?.alamat} unitTelepon={skpd?.telepon} />
    {/if}
    <h1>KARTU INVENTARIS RUANGAN (KIR)</h1>
    <dl>
      <dt>Pengguna Barang</dt><dd>: {kir.skpdNama}</dd>
      <dt>Lokasi</dt><dd>: {kir.lokasiNama}</dd>
      <dt>Ruangan</dt><dd>: {kir.ruangan}</dd>
    </dl>
    <table>
      <thead>
        <tr>
          <th>No.</th><th>Nama Barang</th><th>Merk / Model</th><th>Ukuran / Bahan</th><th>Tahun</th>
          <th>Kode Barang</th><th>Register</th><th>Jml</th><th>Harga (Rp)</th><th>Kondisi</th><th>Keterangan</th>
        </tr>
      </thead>
      <tbody>
        {#each kir.items as item, i (item.assetId)}
          <tr>
            <td class="tengah">{i + 1}</td>
            <td>{item.nama}</td>
            <td>{item.merkTipe ?? '-'}</td>
            <td>{[item.ukuran, item.bahan].filter(Boolean).join(' / ') || '-'}</td>
            <td class="tengah">{item.tahunPerolehan}</td>
            <td>{item.kodeRekening ?? '-'}</td>
            <td>{item.kodeRegister}</td>
            <td class="tengah">1</td>
            <td class="angka">{formatNominal(item.nilaiPerolehan)}</td>
            <td class="tengah">{SINGKAT[item.kondisi]}</td>
            <td>{item.opnameTidakDitemukan ? 'Tidak ditemukan saat opname' : ''}</td>
          </tr>
        {/each}
      </tbody>
      <tfoot>
        <tr>
          <td colspan="7">JUMLAH</td>
          <td class="tengah">{formatNumber(kir.items.length)}</td>
          <td class="angka">{formatNominal(kir.items.reduce((t, i) => t + i.nilaiPerolehan, 0))}</td>
          <td colspan="2"></td>
        </tr>
      </tfoot>
    </table>
    <p>B = Baik, KB = Kurang Baik (rusak ringan), RB = Rusak Berat.</p>
    <div class="ttd">
      {#each [
        { peran: 'Mengetahui,', jabatan: 'Pengguna Barang', nama: skpd?.kepala },
        { peran: ' ', jabatan: 'Penanggung Jawab Ruangan', nama: kir.penanggungJawab },
        { peran: `${instansi.profil?.ibuKota ?? ''}, ${formatDate(new Date(), 'long')}`, jabatan: 'Pengurus Barang', nama: skpd?.pengurusBarang },
      ] as penanda (penanda.jabatan)}
        <div>
          <div>{penanda.peran}</div>
          <div>{penanda.jabatan}</div>
          <div class="ruang"></div>
          <div><u>{penanda.nama || titik}</u></div>
          <div>NIP. {titik}</div>
        </div>
      {/each}
    </div>
  </div>
{/if}

<style>
  .cetak { display: none; }

  .angka-ringkas { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); margin: 0; overflow: hidden; }
  .angka-ringkas div { padding: 12px 18px; box-shadow: -1px 0 0 var(--border), 0 -1px 0 var(--border); }
  .angka-ringkas dt { font-size: 12px; color: var(--muted); }
  .angka-ringkas dd { margin: 3px 0 0; font-size: 15px; font-weight: 650; }
  .saring { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; padding: 12px 16px; border-bottom: 1px solid var(--border); }
  .saring__cari { flex: 1 1 240px; max-width: 360px; }
  .saring__kondisi { display: flex; flex-wrap: wrap; gap: 6px; }
  .barang td { vertical-align: top; }
  .nomor { width: 56px; font-variant-numeric: tabular-nums; }
  .barang__nama { display: block; font-weight: 600; }
  .sub { display: block; margin-top: 2px; font-size: 12px; color: var(--muted); }

  @media (max-width: 760px) {
    .saring__cari { max-width: none; }
    .barang thead { display: none; }
    .barang table, .barang tbody, .barang tr, .barang td { display: block; width: 100%; }
    .barang tr { padding: 10px 0; border-bottom: 1px solid var(--border); }
    .barang td { border: 0; padding: 4px 16px; text-align: left; }
    .barang td[data-label]::before { content: attr(data-label); display: block; font-size: 11px; color: var(--muted); }
  }

  @page kir {
    size: A4 landscape;
    margin: 10mm;
  }

  @media print {
    .layar { display: none; }
    .cetak { display: block; page: kir; color: #000; background: #fff; font: 9pt 'Times New Roman', Times, serif; }
    h1 { font-size: 12pt; text-align: center; margin: 8px 0; }
    dl { display: grid; grid-template-columns: max-content 1fr; gap: 1px 12px; margin: 0 0 8px; }
    dd { margin: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 8pt; }
    th, td { border: 1px solid #000; padding: 2px 4px; vertical-align: top; overflow-wrap: anywhere; }
    tr { break-inside: avoid; }
    tfoot td { font-weight: bold; }
    .tengah { text-align: center; }
    .angka { text-align: right; white-space: nowrap; }
    .ttd { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-top: 16px; text-align: center; break-inside: avoid; }
    .ruang { height: 48px; }
  }
</style>

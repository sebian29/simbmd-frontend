<script lang="ts">
  import type { Asset, AssetMutation, Skpd } from '$lib/types'
  import { KIB_REF, KONDISI_LABEL, STATUS_LABEL, CARA_PEROLEHAN_LABEL } from '$lib/types'
  import { formatRupiah, formatDate, formatDateTime, terbilang } from '$lib/utils/format'

  import { instansi } from '$lib/stores/instansi.svelte'
  import { rincianTerisi } from '$lib/aset-field'
  import { MUTASI_LABEL } from '$lib/utils/laporan'
  import { TINGKAT_LABEL } from '$lib/setup'
  import KopSurat from './KopSurat.svelte'

  import { onMount } from 'svelte'
  import { api } from '$lib/api'

  interface Props {
    asset: Asset
    mutations?: AssetMutation[]
    printDate?: Date
  }

  let {
    asset,
    mutations = [],
    printDate = new Date(),
  }: Props = $props()

  let skpd = $state<Skpd>()
  // Tanpa data SKPD, kop memakai alamat daerah.
  onMount(() => {
    api.master.skpd().then(
      (daftar) => (skpd = daftar.find((s) => s.id === asset.skpdId)),
      () => {},
    )
  })

  const tahunAnggaran = $derived(
    asset.tanggalPerolehan ? new Date(asset.tanggalPerolehan).getFullYear() : new Date().getFullYear(),
  )
</script>

<div class="kib-doc">
  <!-- Kop Surat Resmi Instansi Pemerintah Sesuai Standar Tata Naskah Dinas BMD -->
  {#if instansi.profil}
    <KopSurat profil={instansi.profil} unit={asset.skpdNama} unitAlamat={skpd?.alamat} unitTelepon={skpd?.telepon} />
  {/if}

  <!-- Judul Laporan Sesuai Permendagri 47/2021 -->
  <div class="kib-title-block">
    <h3 class="kib-title">KARTU INVENTARIS BARANG (KIB {asset.kib})</h3>
    <h4 class="kib-subtitle">{KIB_REF[asset.kib].nama.toUpperCase()}</h4>
    <p class="kib-regulasi">
      Lampiran I Peraturan Menteri Dalam Negeri Nomor 47 Tahun 2021 tentang Tata Cara Pelaksanaan Pembukuan, Inventarisasi, dan Pelaporan Barang Milik Daerah
    </p>
  </div>

  <!-- Identitas Pengguna Barang & Lokasi Penempatan -->
  <div class="kib-meta-box">
    <table class="kib-meta-table">
      <tbody>
        <tr>
          <td class="kib-meta-label">Provinsi</td>
          <td class="kib-meta-sep">:</td>
          <td class="kib-meta-val">{instansi.profil?.provinsi.toUpperCase()}</td>
          <td class="kib-meta-label">Pengguna Barang (SKPD)</td>
          <td class="kib-meta-sep">:</td>
          <td class="kib-meta-val"><strong>{asset.skpdNama}</strong></td>
        </tr>
        <tr>
          <td class="kib-meta-label">Kabupaten / Kota</td>
          <td class="kib-meta-sep">:</td>
          <td class="kib-meta-val">{instansi.profil && instansi.profil.tingkat !== 'PROVINSI' ? `${TINGKAT_LABEL[instansi.profil.tingkat]} ${instansi.profil.namaDaerah}`.toUpperCase() : '-'}</td>
          <td class="kib-meta-label">Unit Kerja / Kuasa Pengguna</td>
          <td class="kib-meta-sep">:</td>
          <td class="kib-meta-val">{asset.unitKerja}</td>
        </tr>
        <tr>
          <td class="kib-meta-label">Tahun Anggaran</td>
          <td class="kib-meta-sep">:</td>
          <td class="kib-meta-val"><strong>{tahunAnggaran}</strong></td>
          <td class="kib-meta-label">Lokasi / Ruangan</td>
          <td class="kib-meta-sep">:</td>
          <td class="kib-meta-val">{asset.lokasiNama} {asset.ruangan ? `(Ruangan: ${asset.ruangan})` : ''}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- Rincian Data Pokok Aset (Format Tabel Formal BMD) -->
  <div class="kib-table-section">
    <div class="kib-section-heading">I. IDENTIFIKASI &amp; KODEFIKASI BARANG MILIK DAERAH</div>
    <table class="kib-data-table">
      <tbody>
        <tr>
          <th style="width: 28%">Nama Barang / Aset</th>
          <td style="width: 32%" class="strong">{asset.nama}</td>
          <th style="width: 20%">Kode Register BMD</th>
          <td style="width: 20%" class="mono strong">{asset.kodeRegister}</td>
        </tr>
        <tr>
          <th>Nomor Induk Barang (NIBAR)</th>
          <td class="mono">{asset.nibar || '-'}</td>
          <th>Golongan / Rekening</th>
          <td class="mono">{asset.golongan}</td>
        </tr>
        <tr>
          <th>Jenis Barang</th>
          <td>{asset.jenis}</td>
          <th>Klasifikasi KIB</th>
          <td>KIB {asset.kib} - {KIB_REF[asset.kib].nama} ({KIB_REF[asset.kib].kode})</td>
        </tr>
        <tr>
          <th>Spesifikasi Teknis / Merek</th>
          <td colspan="3">{asset.spesifikasi || '-'}</td>
        </tr>
        {#each rincianTerisi(asset) as [label, nilai] (label)}
          <tr>
            <th>{label}</th>
            <td colspan="3">{nilai}</td>
          </tr>
        {/each}
      </tbody>
    </table>

    <div class="kib-section-heading mt-8">II. PENEMPATAN, ALAMAT &amp; KOORDINAT GEOGRAFIS</div>
    <table class="kib-data-table">
      <tbody>
        <tr>
          <th style="width: 28%">Alamat Lokasi Fisik</th>
          <td colspan="3">{asset.alamat || '-'}</td>
        </tr>
        <tr>
          <th>Titik Koordinat GPS</th>
          <td colspan="3" class="mono">
            {#if asset.koordinat}
              Latitude: {asset.koordinat.lat.toFixed(6)}, Longitude: {asset.koordinat.lng.toFixed(6)}
              <span class="kib-badge-print">(Terverifikasi Sistem Peta)</span>
            {:else}
              - (Belum ditentukan)
            {/if}
          </td>
        </tr>
        <tr>
          <th>Penanggung Jawab Operasional</th>
          <td>{asset.penanggungJawab || '-'}</td>
          <th style="width: 20%">Pengurus Barang</th>
          <td style="width: 20%">{asset.pengurusBarang || '-'}</td>
        </tr>
      </tbody>
    </table>

    <div class="kib-section-heading mt-8">III. ASAL USUL, DOKUMEN &amp; CARA PEROLEHAN</div>
    <table class="kib-data-table">
      <tbody>
        <tr>
          <th style="width: 28%">Tanggal Perolehan</th>
          <td style="width: 32%">{formatDate(asset.tanggalPerolehan, 'long')}</td>
          <th style="width: 20%">Cara Perolehan</th>
          <td style="width: 20%">{CARA_PEROLEHAN_LABEL[asset.caraPerolehan]}</td>
        </tr>
        <tr>
          <th>Sumber Pembiayaan / Dana</th>
          <td>{asset.sumberDana}</td>
          <th>Nomor Dokumen Bukti</th>
          <td class="mono">{asset.nomorDokumen || '-'}</td>
        </tr>
      </tbody>
    </table>

    <div class="kib-section-heading mt-8">IV. PENILAIAN, AKUNTANSI &amp; KONDISI BARANG</div>
    <table class="kib-data-table">
      <tbody>
        <tr>
          <th style="width: 28%">Kondisi Fisik Barang</th>
          <td style="width: 32%"><strong>{KONDISI_LABEL[asset.kondisi]}</strong></td>
          <th style="width: 20%">Status Penggunaan</th>
          <td style="width: 20%"><strong>{STATUS_LABEL[asset.status]}</strong></td>
        </tr>
        <tr>
          <th>Nilai Perolehan Awal</th>
          <td class="strong">{formatRupiah(asset.nilaiPerolehan)}</td>
          <th>Masa Manfaat / Umur</th>
          <td>{asset.umurEkonomis > 0 ? `${asset.umurEkonomis} Tahun` : 'Tidak disusutkan'}</td>
        </tr>
        <tr>
          <th>Terbilang Nilai Perolehan</th>
          <td colspan="3" class="italic">{terbilang(asset.nilaiPerolehan)}</td>
        </tr>
        <tr>
          <th>Akumulasi Penyusutan</th>
          <td>{formatRupiah(asset.akumulasiPenyusutan)}</td>
          <th>Metode Penyusutan</th>
          <td>Garis Lurus (Straight Line Method)</td>
        </tr>
        <tr class="kib-highlight-row">
          <th>Nilai Buku Saat Ini</th>
          <td class="strong">{formatRupiah(asset.nilaiBuku)}</td>
          <th>Sisa Masa Manfaat</th>
          <td>{asset.masaManfaatSisa > 0 ? `${asset.masaManfaatSisa} Tahun` : 'Habis / 0 Tahun'}</td>
        </tr>
        <tr>
          <th>Terbilang Nilai Buku</th>
          <td colspan="3" class="italic">{terbilang(asset.nilaiBuku)}</td>
        </tr>
      </tbody>
    </table>

    {#if mutations.length > 0}
      <div class="kib-section-heading mt-8">V. RIWAYAT MUTASI &amp; PERUBAHAN STATUS BMD</div>
      <table class="kib-data-table">
        <thead>
          <tr class="kib-th-row">
            <th style="width: 5%">No.</th>
            <th style="width: 18%">Tanggal</th>
            <th style="width: 20%">Jenis Mutasi</th>
            <th>Uraian / Keterangan Mutasi</th>
            <th style="width: 18%">Oleh</th>
          </tr>
        </thead>
        <tbody>
          {#each mutations.slice(0, 5) as m, idx (m.id)}
            <tr>
              <td class="text-center">{idx + 1}</td>
              <td>{formatDate(m.tanggal, 'short')}</td>
              <td><strong>{MUTASI_LABEL[m.jenis] ?? m.jenis}</strong></td>
              <td>{m.keterangan}</td>
              <td>{m.oleh}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>

  <!-- Lembar Pengesahan Resmi (Tanda Tangan Sesuai Permendagri 47/2021) -->
  <div class="kib-ttd-block">
    <div class="kib-ttd-date">
      {instansi.profil?.ibuKota}, {formatDate(printDate, 'long')}
    </div>
    <div class="kib-ttd-columns">
      <div class="kib-ttd-box">
        <div class="kib-ttd-role">Mengetahui / Menyetujui,</div>
        <div class="kib-ttd-title">Pengguna Barang / Kuasa Pengguna Barang</div>
        <div class="kib-ttd-skpd">{asset.skpdNama}</div>
        <div class="kib-ttd-space"></div>
        <div class="kib-ttd-name"><u>{asset.penanggungJawab || '................................'}</u></div>
        <div class="kib-ttd-nip">NIP. ................................</div>
      </div>

      <div class="kib-ttd-box">
        <div class="kib-ttd-role">Pengurus Barang Pengguna,</div>
        <div class="kib-ttd-title">Pengurus Barang Pembantu / Unit</div>
        <div class="kib-ttd-skpd">{asset.skpdNama}</div>
        <div class="kib-ttd-space"></div>
        <div class="kib-ttd-name"><u>{asset.pengurusBarang || '................................'}</u></div>
        <div class="kib-ttd-nip">NIP. ................................</div>
      </div>
    </div>
  </div>

  <!-- Catatan Kaki Regulasi Resmi -->
  <footer class="kib-footer">
    <div class="kib-footer__note">
      Catatan: Kartu Inventaris Barang (KIB) ini merupakan dokumen penatausahaan resmi yang sah sesuai Peraturan Menteri Dalam Negeri Republik Indonesia Nomor 47 Tahun 2021 tentang Tata Cara Pelaksanaan Pembukuan, Inventarisasi, dan Pelaporan Barang Milik Daerah. Wajib dimutakhirkan secara berkala saat terjadi mutasi fisik, penambahan nilai, atau perubahan kondisi.
    </div>
    <div class="kib-footer__meta">
      Dokumen SIMBMD ID: {asset.id} | Dicetak pada: {formatDateTime(printDate)} oleh Pengurus Barang
    </div>
  </footer>
</div>

<style>
  .kib-doc {
    background: #ffffff;
    color: #111111;
    font-family: 'Times New Roman', Times, serif;
    font-size: 11pt;
    line-height: 1.35;
    padding: 24px 30px;
    max-width: 820px;
    margin: 0 auto;
    box-sizing: border-box;
  }









  /* Judul Laporan */
  .kib-title-block {
    text-align: center;
    margin: 14px 0 12px 0;
  }

  .kib-title {
    font-size: 13pt;
    font-weight: bold;
    text-decoration: underline;
    margin: 0;
    letter-spacing: 0.5px;
  }

  .kib-subtitle {
    font-size: 11.5pt;
    font-weight: bold;
    margin: 3px 0 0 0;
  }

  .kib-regulasi {
    font-size: 8pt;
    font-style: italic;
    color: #444444;
    margin: 3px 0 0 0;
  }

  /* Metadata SKPD Box */
  .kib-meta-box {
    margin-bottom: 12px;
    font-size: 9.5pt;
  }

  .kib-meta-table {
    width: 100%;
    border-collapse: collapse;
  }

  .kib-meta-table td {
    padding: 2px 4px;
    vertical-align: top;
  }

  .kib-meta-label {
    width: 18%;
    font-weight: 500;
  }

  .kib-meta-sep {
    width: 2%;
    text-align: center;
  }

  .kib-meta-val {
    width: 30%;
  }

  /* Heading Seksi */
  .kib-section-heading {
    font-size: 9.5pt;
    font-weight: bold;
    background: #e6ecf5;
    color: #000000;
    padding: 3px 6px;
    border: 1px solid #000000;
    border-bottom: none;
    letter-spacing: 0.3px;
  }

  .mt-8 {
    margin-top: 8px;
  }

  /* Data Table Formal */
  .kib-data-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 9.5pt;
    margin-bottom: 4px;
  }

  .kib-data-table th,
  .kib-data-table td {
    border: 1px solid #000000;
    padding: 4px 6px;
    vertical-align: top;
  }

  .kib-data-table th {
    background: #f7f9fc;
    font-weight: 600;
    text-align: left;
    color: #111111;
  }

  .kib-th-row th {
    text-align: center;
    background: #e6ecf5;
  }

  .kib-highlight-row th,
  .kib-highlight-row td {
    background: #fdf6ec;
  }

  .strong {
    font-weight: bold;
  }

  .italic {
    font-style: italic;
  }

  .mono {
    font-family: 'Courier New', Courier, monospace;
    font-size: 9pt;
  }

  .text-center {
    text-align: center;
  }

  .kib-badge-print {
    display: inline-block;
    font-size: 8pt;
    color: #166534;
    font-weight: bold;
    margin-left: 6px;
  }

  /* Blok Tanda Tangan */
  .kib-ttd-block {
    margin-top: 20px;
    page-break-inside: avoid;
    break-inside: avoid;
  }

  .kib-ttd-date {
    text-align: right;
    font-size: 10pt;
    margin-bottom: 8px;
    padding-right: 20px;
  }

  .kib-ttd-columns {
    display: flex;
    justify-content: space-between;
    gap: 30px;
  }

  .kib-ttd-box {
    flex: 1;
    text-align: center;
    font-size: 10pt;
  }

  .kib-ttd-role {
    font-weight: 500;
  }

  .kib-ttd-title {
    font-weight: bold;
  }

  .kib-ttd-skpd {
    font-size: 9pt;
  }

  .kib-ttd-space {
    height: 58px;
  }

  .kib-ttd-name {
    font-weight: bold;
    font-size: 10.5pt;
  }

  .kib-ttd-nip {
    font-size: 9pt;
  }

  /* Footer */
  .kib-footer {
    margin-top: 20px;
    padding-top: 8px;
    border-top: 1px dashed #666666;
    font-size: 7.5pt;
    color: #444444;
    line-height: 1.35;
  }

  .kib-footer__note {
    font-style: italic;
    margin-bottom: 3px;
  }

  .kib-footer__meta {
    font-family: 'Courier New', Courier, monospace;
    color: #555555;
  }

  /* Aturan Khusus Cetak Kertas */
  @media print {
    .kib-doc {
      padding: 0 !important;
      max-width: 100% !important;
      font-size: 9.5pt !important;
    }

    .kib-section-heading {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      background: #e6ecf5 !important;
    }

    .kib-data-table th {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      background: #f7f9fc !important;
    }

    .kib-th-row th {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      background: #e6ecf5 !important;
    }

    .kib-highlight-row th,
    .kib-highlight-row td {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
      background: #fdf6ec !important;
    }
  }
  td.mono { overflow-wrap: anywhere; }
</style>

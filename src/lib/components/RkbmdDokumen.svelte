<script lang="ts">
  import type { TabelRkbmd } from '$lib/rkbmd-cetak'

  interface Props {
    tabel: TabelRkbmd
    daerah: [string, string][]
    tempat: string
    tanggal: string
    jabatan: string
    nama: string
    nip: string
  }

  let { tabel, daerah, tempat, tanggal, jabatan, nama, nip }: Props = $props()
  const nomor = $derived(Array.from({ length: tabel.jumlahKolom }, (_, i) => i + 1))
</script>

<div class="rk-doc">
  <header class="rk-judul">
    {#each tabel.judul as baris (baris)}<div>{baris}</div>{/each}
  </header>
  <div class="rk-halaman">Halaman : ..........</div>
  <dl class="rk-daerah">
    {#each daerah as [label, nilai] (label)}
      <div><dt>{label}</dt><dd>: {nilai}</dd></div>
    {/each}
  </dl>

  <table class="rk-tabel">
    <thead>
      {#each tabel.kepala as baris, i (i)}
        <tr>
          {#each baris as sel, j (j)}
            <th rowspan={sel.rowspan} colspan={sel.colspan} scope="col">{sel.teks}</th>
          {/each}
        </tr>
      {/each}
      <tr class="rk-nomor">
        {#each nomor as n (n)}<th>{n}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each tabel.baris as baris, i (i)}
        <tr class:rk-program={baris.grup}>
          {#each baris.sel as sel, j (j)}
            <td class:rk-angka={tabel.angka.includes(j)}>{baris.grup && j === 1 ? baris.grup : sel}</td>
          {/each}
        </tr>
      {:else}
        <tr><td class="rk-kosong" colspan={tabel.jumlahKolom}>Nihil</td></tr>
      {/each}
    </tbody>
  </table>

  <div class="rk-ttd">
    <div>{tempat || '....................'}, {tanggal || '....................'}</div>
    <div>Pengguna Barang</div>
    <div>{jabatan}</div>
    <div class="rk-ttd__ruang"></div>
    <div class="rk-ttd__nama">{nama || '....................................'}</div>
    <div>NIP. {nip || '....................................'}</div>
  </div>
</div>

<style>
  @page rkbmd {
    size: A4 landscape;
    margin: 10mm;
  }
  .rk-doc {
    page: rkbmd;
    padding: 24px;
    background: #fff;
    color: #000;
    font-family: Arial, Helvetica, sans-serif;
    font-size: 9pt;
  }
  .rk-judul {
    text-align: center;
    font-weight: 700;
    line-height: 1.5;
    margin-bottom: 12px;
  }
  .rk-halaman {
    text-align: right;
  }
  .rk-daerah {
    margin: 0 0 8px;
    font-weight: 700;
  }
  .rk-daerah div {
    display: grid;
    grid-template-columns: 170px 1fr;
  }
  .rk-daerah dd {
    margin: 0;
  }
  .rk-tabel {
    width: 100%;
    border-collapse: collapse;
    font-size: 7.5pt;
  }
  .rk-tabel th,
  .rk-tabel td {
    border: 1px solid #000;
    padding: 3px 4px;
    vertical-align: top;
    overflow-wrap: anywhere;
    color: #000;
  }
  .rk-tabel thead th {
    background: #d9d9d9;
    text-align: center;
    vertical-align: middle;
    overflow-wrap: normal;
    text-transform: none;
    letter-spacing: 0;
    font-size: 7.5pt;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .rk-nomor th {
    font-weight: 400;
  }
  .rk-program td {
    font-weight: 700;
  }
  .rk-angka {
    text-align: right;
    white-space: nowrap;
  }
  .rk-kosong {
    text-align: center;
  }
  .rk-ttd {
    margin: 18px 0 0 auto;
    width: 280px;
    break-inside: avoid;
  }
  .rk-ttd__ruang {
    height: 56px;
  }
  .rk-ttd__nama {
    font-weight: 700;
    text-decoration: underline;
  }
  @media print {
    .rk-doc {
      padding: 0;
    }
    .rk-tabel thead {
      display: table-header-group;
    }
    .rk-tabel tr {
      break-inside: avoid;
    }
  }
</style>

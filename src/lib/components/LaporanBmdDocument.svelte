<script lang="ts">
  import { instansi } from '$lib/stores/instansi.svelte'
  import KopSurat from './KopSurat.svelte'
  import type { LaporanColumn, LaporanDokumen, LaporanRow } from '$lib/utils/laporan'
  import { formatDate, formatDateTime, formatNominal, formatNumber, formatPercent } from '$lib/utils/format'

  interface Props {
    dokumen: LaporanDokumen
    printDate?: Date
  }

  let { dokumen, printDate = new Date() }: Props = $props()

  const formatCell = (value: LaporanRow[string], column: LaporanColumn): string => {
    if (value === null || value === undefined) return '-'
    if (value === '') return ''
    switch (column.format) {
      case 'currency':
        // Satuan sudah tertulis di judul kolom, jadi angkanya tidak diawali "Rp".
        return formatNominal(Number(value))
      case 'number':
        return formatNumber(Number(value))
      case 'percent':
        return formatPercent(Number(value), 1)
      case 'date':
        return formatDate(String(value), 'short')
      default:
        return String(value)
    }
  }

  /** Kolom berisi nomor panjang tanpa spasi, jadi boleh dipotong di mana saja. */
  const SANDI = /kode|register|nibar|nomor/i

  const align = (column: LaporanColumn): string => column.align ?? 'left'

  const formatTotalCell = (value: LaporanRow[string], column: LaporanColumn): string => {
    if (value === null || value === undefined) return ''
    return formatCell(value, column)
  }
</script>

<div class="lap-doc" class:lap-doc--lanskap={dokumen.lanskap}>
  {#if instansi.profil}
    <KopSurat profil={instansi.profil} unit={dokumen.unit} unitAlamat={dokumen.unitAlamat} unitTelepon={dokumen.unitTelepon} />
  {/if}

  <div class="lap-title-block">
    <div class="lap-kode">{dokumen.kode}</div>
    <h3 class="lap-title">{dokumen.judul.toUpperCase()}</h3>
    <h4 class="lap-subtitle">{dokumen.subjudul}</h4>
    <p class="lap-regulasi">{dokumen.peraturan}</p>
  </div>

  <div class="lap-meta">
    {#each dokumen.filter as item (item.label)}
      <div class="lap-meta__item">
        <span class="lap-meta__label">{item.label}</span>
        <span class="lap-meta__sep">:</span>
        <strong class="lap-meta__value">{item.value}</strong>
      </div>
    {/each}
    <div class="lap-meta__item lap-meta__item--wide">
      <span class="lap-meta__label">Periode Laporan</span>
      <span class="lap-meta__sep">:</span>
      <strong class="lap-meta__value">{dokumen.periode}</strong>
    </div>
  </div>

  <div class="lap-metrics">
    {#each dokumen.metrics as metric (metric.label)}
      <div class="lap-metric">
        <div class="lap-metric__label">{metric.label}</div>
        <div class="lap-metric__value">{metric.value}</div>
        {#if metric.hint}<div class="lap-metric__hint">{metric.hint}</div>{/if}
      </div>
    {/each}
  </div>

  {#each dokumen.tables as table, tableIndex (tableIndex)}
    <section class="lap-table-section" class:lap-break={table.breakBefore}>
      {#if table.title}
        <div class="lap-section-heading">{table.title}</div>
      {/if}
      {#if table.note}
        <div class="lap-table-note">{table.note}</div>
      {/if}

      <table class="lap-table">
        <thead>
          <tr>
            {#each table.columns as column (column.key)}
              <th style={`width:${column.width ?? 'auto'};text-align:${align(column)}`}>{column.label}</th>
            {/each}
          </tr>
          {#if table.nomorKolom}
            <tr class="lap-nomor-kolom">
              {#each table.columns as column, i (column.key)}
                <th>{i + 1}</th>
              {/each}
            </tr>
          {/if}
        </thead>
        <tbody>
          {#each table.rows as row, rowIndex (rowIndex)}
            <tr class:lap-merah={row.merah}>
              {#each table.columns as column (column.key)}
                <td style={`text-align:${align(column)}`} class:lap-strong={column.strong} class:lap-sandi={SANDI.test(column.key)} class:lap-nowrap={column.format === 'currency' || column.format === 'number'}>
                  {formatCell(row[column.key], column)}
                </td>
              {/each}
            </tr>
          {:else}
            <tr>
              <td colspan={table.columns.length} class="lap-empty">
                {table.emptyText ?? 'Tidak ada data pada filter ini.'}
              </td>
            </tr>
          {/each}
        </tbody>
        {#if table.totals && table.rows.length > 0}
          <tfoot>
            <tr class="lap-total-row">
              {#each table.columns as column (column.key)}
                <td style={`text-align:${align(column)}`} class:lap-nowrap={column.format === 'currency' || column.format === 'number'}>{formatTotalCell(table.totals[column.key], column)}</td>
              {/each}
            </tr>
          </tfoot>
        {/if}
      </table>
    </section>
  {/each}

  {#if dokumen.tables.length === 0}
    <div class="lap-empty lap-empty--box">Tidak ada data yang dapat ditampilkan pada filter ini.</div>
  {/if}

  <div class="lap-ttd">
    <div class="lap-ttd-date">{instansi.profil?.ibuKota}, {formatDate(printDate, 'long')}</div>
    <div class="lap-ttd-columns">
      {#each [dokumen.ttd.kiri, dokumen.ttd.kanan] as signer, index (index)}
        <div class="lap-ttd-box">
          <div class="lap-ttd-role">{signer.peran}</div>
          <div class="lap-ttd-title">{signer.jabatan}</div>
          <div class="lap-ttd-skpd">{signer.skpd}</div>
          <div class="lap-ttd-space"></div>
          <div class="lap-ttd-name"><u>{signer.nama}</u></div>
          <div class="lap-ttd-nip">{signer.nip}</div>
        </div>
      {/each}
    </div>
  </div>

  <footer class="lap-footer">
    <div class="lap-footer__note">{dokumen.catatan}</div>
    <div class="lap-footer__meta">
      SIMBMD · {dokumen.jenis} · {formatNumber(dokumen.jumlahBaris)} baris data · Dicetak {formatDateTime(printDate)}
    </div>
  </footer>
</div>

<style>
  .lap-doc {
    background: #ffffff;
    color: #111111;
    font-family: 'Times New Roman', Times, serif;
    font-size: 10.5pt;
    line-height: 1.32;
    padding: 24px 30px;
    max-width: 860px;
    margin: 0 auto;
    box-sizing: border-box;
  }








  /* Judul */
  .lap-title-block {
    text-align: center;
    margin: 12px 0 10px 0;
  }

  .lap-kode {
    font-size: 8pt;
    font-weight: bold;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #333333;
    margin-bottom: 2px;
  }

  .lap-title {
    font-size: 12.5pt;
    font-weight: bold;
    text-decoration: underline;
    margin: 0;
    letter-spacing: 0.5px;
  }

  .lap-subtitle {
    font-size: 10.5pt;
    font-weight: bold;
    margin: 3px 0 0 0;
  }

  .lap-regulasi {
    font-size: 7.8pt;
    font-style: italic;
    color: #444444;
    margin: 3px 0 0 0;
  }

  /* Metadata filter */
  .lap-meta {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2px 22px;
    font-size: 9pt;
    border: 1px solid #999999;
    background: #f7f9fc;
    padding: 7px 10px;
    margin-bottom: 10px;
  }

  .lap-meta__item {
    display: flex;
    gap: 4px;
    align-items: baseline;
    min-width: 0;
  }

  .lap-meta__item--wide {
    grid-column: 1 / -1;
  }

  .lap-meta__label {
    flex: 0 0 42%;
    color: #333333;
  }

  .lap-meta__sep {
    flex: none;
  }

  .lap-meta__value {
    flex: 1;
    min-width: 0;
  }

  /* Ringkasan angka */
  .lap-metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
    margin-bottom: 12px;
  }

  .lap-metric {
    border: 1px solid #000000;
    padding: 5px 7px;
    background: #ffffff;
    min-width: 0;
  }

  .lap-metric__label {
    font-size: 7.2pt;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: #444444;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .lap-metric__value {
    font-size: 10pt;
    font-weight: bold;
    margin-top: 1px;
    word-break: break-word;
  }

  .lap-metric__hint {
    font-size: 7pt;
    color: #555555;
    margin-top: 1px;
  }

  /* Tabel */
  .lap-table-section {
    margin-bottom: 12px;
  }

  .lap-section-heading {
    font-size: 9pt;
    font-weight: bold;
    background: #e6ecf5;
    color: #000000;
    padding: 3px 6px;
    border: 1px solid #000000;
    border-bottom: none;
    letter-spacing: 0.2px;
  }

  .lap-table-note {
    font-size: 7.4pt;
    font-style: italic;
    color: #444444;
    padding: 2px 6px;
    background: #fffdf5;
    border-left: 1px solid #000000;
    border-right: 1px solid #000000;
  }

  .lap-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 7.9pt;
    /* Kolom mengikuti panjang angka, jadi nominal besar tidak keluar dari selnya. */
    table-layout: auto;
  }

  .lap-table th,
  .lap-table td {
    border: 1px solid #000000;
    padding: 3px 4px;
    vertical-align: top;
    overflow-wrap: break-word;
  }

  .lap-table td.lap-sandi {
    overflow-wrap: anywhere;
  }

  .lap-table th {
    background: #f0f4fa;
    font-weight: 600;
    text-align: left;
  }

  .lap-table tbody tr:nth-child(even) td {
    background: #fbfcfe;
  }

  .lap-table tfoot td {
    background: #eef2f8;
    font-weight: bold;
  }

  /* Nama barang dan kode register dipisah baris. */
  .lap-table tbody td:not(.lap-nowrap) {
    white-space: pre-line;
  }

  .lap-table tbody tr.lap-merah td {
    color: #c00000;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }

  .lap-nomor-kolom th {
    text-align: center !important;
    font-weight: normal;
    padding-block: 0;
  }

  .lap-doc--lanskap {
    page: lanskap;
    max-width: 1180px;
  }

  .lap-doc--lanskap .lap-table {
    font-size: 7pt;
  }

  .lap-doc--lanskap .lap-table th,
  .lap-doc--lanskap .lap-table td {
    padding-inline: 2px;
  }

  .lap-strong {
    font-weight: bold;
  }

  .lap-nowrap {
    white-space: nowrap;
  }

  .lap-empty {
    text-align: center;
    font-style: italic;
    color: #555555;
    padding: 8px 6px;
  }

  .lap-empty--box {
    border: 1px dashed #999999;
    padding: 18px;
    margin-bottom: 12px;
  }

  /* Tanda tangan */
  .lap-ttd {
    margin-top: 18px;
    break-inside: avoid;
    page-break-inside: avoid;
  }

  .lap-ttd-date {
    text-align: right;
    font-size: 9.5pt;
    margin-bottom: 8px;
    padding-right: 20px;
  }

  .lap-ttd-columns {
    display: flex;
    justify-content: space-between;
    gap: 30px;
  }

  .lap-ttd-box {
    flex: 1;
    text-align: center;
    font-size: 9.5pt;
  }

  .lap-ttd-role {
    font-weight: 500;
  }

  .lap-ttd-title {
    font-weight: bold;
  }

  .lap-ttd-skpd {
    font-size: 8.6pt;
  }

  .lap-ttd-space {
    height: 52px;
  }

  .lap-ttd-name {
    font-weight: bold;
    font-size: 10pt;
  }

  .lap-ttd-nip {
    font-size: 8.6pt;
  }

  /* Footer */
  .lap-footer {
    margin-top: 16px;
    padding-top: 7px;
    border-top: 1px dashed #666666;
    font-size: 7.2pt;
    color: #444444;
    line-height: 1.35;
  }

  .lap-footer__note {
    font-style: italic;
    margin-bottom: 3px;
  }

  .lap-footer__meta {
    font-family: 'Courier New', Courier, monospace;
    color: #555555;
  }

  /* Cetak */
  @page lanskap {
    size: A4 landscape;
    margin: 8mm;
  }

  @media print {
    .lap-doc {
      padding: 0 !important;
      max-width: 100% !important;
      font-size: 9.5pt !important;
    }

    .lap-break {
      break-before: page;
      page-break-before: always;
    }

    .lap-doc--lanskap .lap-table {
      font-size: 6.6pt !important;
    }

    .lap-doc:not(.lap-doc--lanskap) .lap-table {
      font-size: 7.4pt !important;
    }

    .lap-table thead {
      display: table-header-group;
    }

    .lap-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    .lap-metric,
    .lap-section-heading,
    .lap-table th,
    .lap-table tfoot td {
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  }
</style>

<script lang="ts">
  import { imporAset } from '$lib/stores/impor-aset.svelte'
  import { persen, teksSisa } from '$lib/impor-batch'
  import { downloadCsv, formatNumber } from '$lib/utils/format'
  import Icon from './Icon.svelte'

  let ciut = $state(false)

  const bagian = $derived(persen(imporAset.diproses, imporAset.total))
  const judul = $derived(
    imporAset.status === 'berjalan' ? 'Mengimpor aset'
      : imporAset.status === 'selesai' ? 'Impor selesai'
      : imporAset.status === 'dihentikan' ? 'Impor dihentikan'
      : 'Impor gagal',
  )

  const duplikat = $derived(imporAset.ditolak.filter((d) => d.pesan.startsWith('Duplikat')).length)

  const unduhDitolak = () => {
    const kolom = Object.keys(imporAset.ditolak[0]?.data ?? {}).filter((k) => k !== 'galat')
    downloadCsv(
      'baris-ditolak.csv',
      [...kolom, 'galat'],
      imporAset.ditolak.map((d) => [...kolom.map((k) => d.data[k]), `Baris ${d.nomor}: ${d.pesan}`]),
    )
  }
</script>

{#if imporAset.status !== 'kosong'}
  <section class="impor-panel" aria-label="Proses impor aset">
    <header>
      <div class="grow">
        <strong>{judul}{imporAset.berjalan ? ` ${bagian}%` : ''}</strong>
        <div class="nama" title={imporAset.berkas}>{imporAset.berkas}</div>
      </div>
      <button type="button" class="ikon" onclick={() => (ciut = !ciut)} aria-expanded={!ciut} aria-label={ciut ? 'Tampilkan rincian' : 'Ciutkan rincian'}>
        <Icon name={ciut ? 'chevronLeft' : 'chevronDown'} size={16} />
      </button>
      {#if !imporAset.berjalan}
        <button type="button" class="ikon" onclick={() => imporAset.buang()} aria-label="Tutup"><Icon name="xCircle" size={16} /></button>
      {/if}
    </header>
    <div class="bilah" role="progressbar" aria-label="Kemajuan impor" aria-valuenow={bagian} aria-valuemin="0" aria-valuemax="100">
      <span class={imporAset.status} style:width="{bagian}%"></span>
    </div>
    {#if !ciut}
      <div class="rincian">
        <p>{formatNumber(imporAset.diproses)} dari {formatNumber(imporAset.total)} baris diproses</p>
        <p><strong>{formatNumber(imporAset.ditambahkan)}</strong> ditambahkan, <strong class:merah={imporAset.ditolak.length}>{formatNumber(imporAset.ditolak.length)}</strong> ditolak{duplikat ? ` (${formatNumber(duplikat)} duplikat)` : ''}</p>
        {#if imporAset.berjalan}
          <p class="redup">{imporAset.sisa === null ? 'Menghitung sisa waktu…' : `Selesai ${teksSisa(imporAset.sisa)}.`} Anda boleh membuka menu lain, tetapi jangan tutup atau muat ulang tab.</p>
          <button type="button" class="btn btn--sm" onclick={() => imporAset.hentikan()}>Hentikan</button>
        {:else}
          {#if imporAset.pesanGalat}<p class="merah" role="alert">{imporAset.pesanGalat}</p>{/if}
          {#if imporAset.diproses < imporAset.total}
            <p class="redup">Mulai baris {formatNumber(imporAset.diproses + 2)} belum diimpor.</p>
          {/if}
          {#if imporAset.ditolak.length}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <ul tabindex="0" aria-label="Baris ditolak">
              {#each imporAset.ditolak.slice(0, 100) as d (d.nomor)}<li>Baris {d.nomor}: {d.pesan}</li>{/each}
            </ul>
            {#if imporAset.ditolak.length > 100}
              <p class="redup">{formatNumber(imporAset.ditolak.length - 100)} baris lain ada di berkas unduhan.</p>
            {/if}
          {/if}
          <div class="row row--wrap gap-8">
            {#if imporAset.ditolak.length}
              <button type="button" class="btn btn--sm" onclick={unduhDitolak}><Icon name="download" size={14} /> Unduh baris ditolak</button>
            {/if}
            {#if imporAset.ditambahkan}<a class="btn btn--sm btn--primary" href="#/aset" onclick={() => imporAset.lihat++}>Lihat data aset</a>{/if}
          </div>
        {/if}
      </div>
    {/if}
  </section>
{/if}

<style>
  .impor-panel {
    position: fixed; right: 18px; bottom: 18px; z-index: 90; width: min(360px, calc(100vw - 36px));
    background: var(--surface); color: var(--text); border: 1px solid var(--border);
    border-radius: var(--radius); box-shadow: 0 10px 30px rgba(0, 0, 0, 0.22); overflow: hidden;
  }
  /* Notifikasi naik ke atas panel agar tidak saling menutupi. */
  :global(body:has(.impor-panel) .toast-stack) { bottom: 320px; }
  header { display: flex; align-items: center; gap: 4px; padding: 10px 8px 8px 14px; font-size: 13px; }
  .grow { flex: 1; min-width: 0; }
  .nama { font-size: 11.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ikon { display: grid; place-items: center; width: 40px; height: 40px; flex: none; border: 0; background: none; color: var(--muted); cursor: pointer; border-radius: var(--radius-sm); }
  .ikon:hover { color: var(--text); background: var(--brand-soft); }
  .bilah { height: 6px; background: var(--border); }
  .bilah span { display: block; height: 100%; background: var(--brand); transition: width 0.25s ease; }
  .bilah span.gagal { background: var(--danger); }
  .rincian { display: flex; flex-direction: column; gap: 6px; padding: 10px 14px 14px; font-size: 12.5px; align-items: flex-start; }
  .rincian p, .rincian ul { margin: 0; }
  .rincian ul { padding-left: 18px; color: var(--muted); max-height: min(140px, 22vh); overflow: auto; overflow-wrap: anywhere; }
  .redup { color: var(--muted); }
  .merah { color: var(--danger); }
  @media print { .impor-panel { display: none; } }
  @media (prefers-reduced-motion: reduce) { .bilah span { transition: none; } }
</style>

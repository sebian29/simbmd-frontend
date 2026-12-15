<script lang="ts">
  import { CATATAN_RILIS, MODUL_TUR, TANYA_JAWAB, VERSI } from '$lib/bantuan'
  import { config } from '$lib/config'
  import { auth } from '$lib/stores/auth.svelte'
  import { tur } from '$lib/stores/tur.svelte'
  import { formatDate } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'

  const modul = $derived(MODUL_TUR.filter((m) => !m.peran || (auth.user && m.peran.includes(auth.user.role))))
</script>

<PageHeader
  title="Bantuan"
  subtitle="Tutorial, tanya jawab, dan catatan rilis"
  icon="info"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Bantuan' }]}
/>

<div class="bantuan">
  <div class="bantuan__utama">
    <section class="card" aria-labelledby="judul-tutorial">
      <div class="card__head">
        <div>
          <h2 class="card__title" id="judul-tutorial">Tutorial</h2>
          <div class="card__sub">Panduan berjalan langsung di halaman terkait. Tidak ada data yang diubah.</div>
        </div>
      </div>
      <ul class="modul">
        {#each modul as m (m.id)}
          <li>
            <div class="grow">
              <div class="modul__judul">{m.judul}</div>
              <div class="field__hint">{m.ringkasan} {m.langkah.length} langkah.</div>
            </div>
            <button type="button" class="btn btn--sm" onclick={() => tur.mulai(m)} aria-label={`Mulai tutorial ${m.judul}`}>Mulai</button>
          </li>
        {/each}
      </ul>
    </section>

    <section class="card" aria-labelledby="judul-faq">
      <div class="card__head"><h2 class="card__title" id="judul-faq">Tanya Jawab</h2></div>
      <div class="faq">
        {#each TANYA_JAWAB as item (item.tanya)}
          <details>
            <summary>{item.tanya}<Icon name="chevronDown" size={15} /></summary>
            <p>{item.jawab}</p>
          </details>
        {/each}
      </div>
    </section>
  </div>

  <div class="bantuan__samping">
    <section class="card" aria-labelledby="judul-versi">
      <div class="card__head"><h2 class="card__title" id="judul-versi">Versi Aplikasi</h2></div>
      <div class="card__body">
        <div class="versi">{config.appName} {VERSI}</div>
        <div class="field__hint">{config.appLongName}{config.useMock ? ' · mode data contoh' : ''}</div>
      </div>
    </section>

    <section class="card" aria-labelledby="judul-rilis">
      <div class="card__head"><h2 class="card__title" id="judul-rilis">Catatan Rilis</h2></div>
      <div class="card__body">
        {#each CATATAN_RILIS as rilis (rilis.versi)}
          <div class="rilis">
            <div><strong>{rilis.versi}</strong> <span class="field__hint">{formatDate(rilis.tanggal, 'long')}</span></div>
            <ul>
              {#each rilis.butir as butir (butir)}<li>{butir}</li>{/each}
            </ul>
          </div>
        {/each}
      </div>
    </section>
  </div>
</div>

<style>
  .bantuan { display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr); gap: 16px; align-items: start; }
  .bantuan__utama, .bantuan__samping { display: grid; gap: 16px; }
  .modul { list-style: none; margin: 0; padding: 0; }
  .modul li { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--border); }
  .modul__judul { font-weight: 600; }
  details { border-top: 1px solid var(--border); }
  summary { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 44px; padding: 10px 18px; cursor: pointer; font-weight: 550; list-style: none; }
  summary::-webkit-details-marker { display: none; }
  details[open] summary :global(svg) { transform: rotate(180deg); }
  details p { margin: 0; padding: 0 18px 14px; color: var(--muted); max-width: 68ch; }
  .versi { font-size: 18px; font-weight: 700; }
  .rilis + .rilis { margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); }
  .rilis ul { margin: 6px 0 0; padding-left: 18px; list-style: disc; }
  .rilis li { margin-top: 4px; }
  @media (max-width: 900px) { .bantuan { grid-template-columns: 1fr; } }
</style>

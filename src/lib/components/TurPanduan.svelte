<script lang="ts">
  import { tick } from 'svelte'
  import { router } from '$lib/router.svelte'
  import { tur } from '$lib/stores/tur.svelte'

  const langkah = $derived(tur.modul?.langkah[tur.langkah] ?? null)
  const terakhir = $derived(tur.modul ? tur.langkah === tur.modul.langkah.length - 1 : false)

  let sasaran: HTMLElement | null = null
  let kotak = $state<{ top: number; left: number; width: number; height: number } | null>(null)
  let kartu = $state<HTMLElement>()
  let posisi = $state('')

  const ukur = () => {
    const r = sasaran?.getBoundingClientRect()
    // Sasaran yang tersembunyi (misalnya menu di layar kecil) diganti penjelasan di tengah layar.
    const tampak = r && r.width > 0 && r.right > 0 && r.left < innerWidth
    kotak = tampak ? { top: r.top - 6, left: r.left - 6, width: r.width + 12, height: r.height + 12 } : null
    if (!kotak || !kartu || innerWidth < 640) {
      posisi = ''
      return
    }
    const { offsetWidth: lebar, offsetHeight: tinggi } = kartu
    const jepit = (n: number, maks: number) => Math.max(12, Math.min(n, maks - 12))
    const bawah = kotak.top + kotak.height + 12
    let top = bawah
    let left = kotak.left
    if (bawah + tinggi > innerHeight) {
      if (kotak.top - tinggi - 12 > 0) top = kotak.top - tinggi - 12
      else {
        // Sasaran setinggi layar: letakkan kartu di sampingnya.
        top = kotak.top
        left = kotak.left + kotak.width + 12
      }
    }
    posisi = `top:${jepit(top, innerHeight - tinggi)}px;left:${jepit(left, innerWidth - lebar)}px`
  }

  let urutan = 0
  $effect(() => {
    const l = langkah
    const nomor = ++urutan
    sasaran = null
    kotak = null
    posisi = ''
    if (!l) return
    if (router.path !== l.rute) router.navigate(l.rute)

    let timer: ReturnType<typeof setTimeout>
    let sisa = 30
    const cari = async () => {
      if (nomor !== urutan) return
      const node = l.sasaran ? document.querySelector<HTMLElement>(l.sasaran) : null
      // Halaman tujuan bisa masih memuat data.
      if (!node && l.sasaran && sisa-- > 0) {
        timer = setTimeout(cari, 100)
        return
      }
      sasaran = node
      node?.scrollIntoView({ block: node.offsetHeight > innerHeight * 0.6 ? 'start' : 'center' })
      await tick()
      ukur()
      kartu?.querySelector<HTMLElement>('[data-utama]')?.focus({ preventScroll: true })
    }
    void tick().then(cari)

    // Isi halaman yang baru selesai dimuat bisa menggeser sasaran.
    const susulan = setTimeout(ukur, 600)
    return () => {
      clearTimeout(timer)
      clearTimeout(susulan)
    }
  })

  const maju = () => (terakhir ? tur.selesai() : tur.langkah++)
  const mundur = () => tur.langkah > 0 && tur.langkah--

  const tombol = (e: KeyboardEvent) => {
    if (!langkah) return
    if (e.key === 'Escape') tur.selesai()
    else if (e.key === 'ArrowRight') maju()
    else if (e.key === 'ArrowLeft') mundur()
    else if (e.key === 'Tab' && kartu) {
      // Fokus tidak boleh keluar dari kartu selama tutorial berjalan.
      const daftar = [...kartu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
      const i = daftar.indexOf(document.activeElement as HTMLButtonElement)
      e.preventDefault()
      daftar[(i + (e.shiftKey ? -1 : 1) + daftar.length) % daftar.length]?.focus()
    }
  }
</script>

<svelte:window onkeydown={tombol} onresize={ukur} onscrollcapture={ukur} />

{#if langkah && tur.modul}
  <div class="tur">
    {#if kotak}
      <div class="tur__sorot" style="top:{kotak.top}px;left:{kotak.left}px;width:{kotak.width}px;height:{kotak.height}px"></div>
    {:else}
      <div class="tur__gelap"></div>
    {/if}
    <div class="tur__kartu" class:tengah={!posisi} style={posisi} bind:this={kartu} role="dialog" aria-modal="true" aria-labelledby="tur-judul" aria-describedby="tur-isi">
      <p class="tur__hitung">{tur.modul.judul} · langkah {tur.langkah + 1} dari {tur.modul.langkah.length}</p>
      <h2 id="tur-judul">{langkah.judul}</h2>
      <p id="tur-isi">{langkah.isi}</p>
      <div class="tur__aksi">
        <button type="button" class="btn btn--ghost btn--sm" onclick={() => tur.selesai()}>Akhiri</button>
        <span class="grow"></span>
        <button type="button" class="btn btn--sm" disabled={tur.langkah === 0} onclick={mundur}>Kembali</button>
        <button type="button" class="btn btn--sm btn--primary" data-utama onclick={maju}>{terakhir ? 'Selesai' : 'Lanjut'}</button>
      </div>
    </div>
  </div>
{/if}

<style>
  /* Lapisan penuh menahan klik ke halaman selama tutorial berjalan. */
  .tur { position: fixed; inset: 0; z-index: 1000; }
  .tur__gelap { position: absolute; inset: 0; background: rgb(0 0 0 / 0.55); }
  .tur__sorot { position: fixed; border: 2px solid var(--brand); border-radius: 10px; box-shadow: 0 0 0 9999px rgb(0 0 0 / 0.55); }
  .tur__kartu {
    position: fixed; width: min(340px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto;
    padding: 16px; border: 1px solid var(--border-strong); border-radius: var(--radius); background: var(--surface); color: var(--text);
  }
  .tur__kartu.tengah { left: 50%; bottom: 16px; transform: translateX(-50%); }
  h2 { margin: 4px 0 6px; font-size: 16px; }
  p { margin: 0; }
  .tur__hitung { font-size: 12px; color: var(--muted); }
  .tur__aksi { display: flex; align-items: center; gap: 6px; margin-top: 14px; }
</style>

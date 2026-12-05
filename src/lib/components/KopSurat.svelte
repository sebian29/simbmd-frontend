<script lang="ts">
  import { alamatLengkap, barisKontak, namaPemerintah, type InstansiProfil } from '$lib/setup'
  import LambangInstansi from './LambangInstansi.svelte'

  /** unit kosong berarti dokumen tingkat daerah. */
  let { profil, unit = '', unitAlamat = '', unitTelepon = '' }: {
    profil: InstansiProfil
    unit?: string
    unitAlamat?: string
    unitTelepon?: string
  } = $props()

  const alamat = $derived(unitAlamat.trim() || alamatLengkap(profil))
  const kontak = $derived(barisKontak({ ...profil, telepon: unitTelepon.trim() || profil.telepon }))
</script>

<header class="kop">
  <div class="kop__logo"><LambangInstansi logo={profil.logo} /></div>
  <div class="kop__teks">
    <p class="kop__pemerintah">{namaPemerintah(profil).toUpperCase()}</p>
    {#if unit}<p class="kop__unit">{unit.toUpperCase()}</p>{/if}
    <p class="kop__alamat">{alamat}<br />{kontak}</p>
  </div>
</header>

<style>
  .kop { display: flex; align-items: center; gap: 16px; margin-bottom: 12px; border-bottom: 3px double #000; padding-bottom: 8px; color: #111; font-family: 'Times New Roman', Times, serif; }
  .kop__logo { flex: none; width: 60px; }
  .kop__teks { flex: 1; min-width: 0; text-align: center; overflow-wrap: anywhere; }
  .kop p { margin: 0; }
  .kop__pemerintah { font-size: 14pt; font-weight: 700; line-height: 1.2; }
  .kop__unit { font-size: 12.5pt; font-weight: 700; line-height: 1.25; }
  .kop .kop__alamat { font-size: 9pt; line-height: 1.35; margin-top: 3px; }
</style>

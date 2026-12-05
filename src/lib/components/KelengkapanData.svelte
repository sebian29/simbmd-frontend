<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { canAddMasterData } from '$lib/master-data-permissions'

  let kurang = $state<{ teks: string; tautan: string; aksi: string }[]>([])

  onMount(async () => {
    if (!canAddMasterData(auth.user?.role)) return
    try {
      const [skpd, lokasi, dana, pengguna] = await Promise.all([
        api.master.skpd(),
        api.master.locations(),
        api.master.fundingSources(),
        api.users.list({ size: 200 }),
      ])
      const tanpaAlamat = skpd.filter((s) => !s.alamat).length
      kurang = [
        !lokasi.length && { teks: 'Belum ada lokasi aset.', tautan: '#/master?tab=lokasi', aksi: 'Isi lokasi' },
        !dana.length && { teks: 'Belum ada sumber dana.', tautan: '#/master?tab=dana', aksi: 'Isi sumber dana' },
        !pengguna.content.some((u) => u.role === 'ADMIN_BMD') && { teks: 'Belum ada akun Admin BMD.', tautan: '#/pengguna', aksi: 'Buat akun' },
        tanpaAlamat > 0 && { teks: `${tanpaAlamat} SKPD belum punya alamat kantor.`, tautan: '#/master', aksi: 'Lengkapi alamat' },
      ].filter((x) => !!x)
    } catch {
      // Daftar ini hanya pengingat; dashboard tetap dipakai bila gagal dimuat.
      kurang = []
    }
  })
</script>

{#if kurang.length}
  <section class="card mb-16" aria-labelledby="kelengkapan">
    <div class="card__body">
      <h2 id="kelengkapan">Lengkapi pengaturan</h2>
      <ul>
        {#each kurang as k (k.teks)}
          <li><span>{k.teks}</span> <a href={k.tautan}>{k.aksi}</a></li>
        {/each}
      </ul>
    </div>
  </section>
{/if}

<style>
  h2 { margin: 0 0 4px; font-size: 14.5px; }
  ul { list-style: none; margin: 0; padding: 0; }
  li { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; }
  a { display: inline-flex; align-items: center; min-height: 44px; }
</style>

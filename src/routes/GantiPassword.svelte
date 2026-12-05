<script lang="ts">
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { router } from '$lib/router.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { PANJANG_PASSWORD_MIN, galatPasswordBaru } from '$lib/setup'

  let lama = $state('')
  let baru = $state('')
  let ulang = $state('')
  let lihat = $state(false)
  let galat = $state('')
  let menyimpan = $state(false)

  const simpan = async (event: SubmitEvent) => {
    event.preventDefault()
    if (menyimpan) return
    galat = lama ? galatPasswordBaru(lama, baru, ulang) : 'Password sementara wajib diisi.'
    if (galat) return
    menyimpan = true
    try {
      await api.auth.gantiPassword({ passwordLama: lama, passwordBaru: baru })
      auth.passwordDiganti()
      toast.success('Password diganti.')
    } catch (err) {
      const e = err as { detail?: string; messageForUser?: string }
      galat = e.detail || e.messageForUser || 'Password gagal diganti.'
    } finally {
      menyimpan = false
    }
  }

  const keluar = async () => {
    await auth.logout()
    router.navigate('/login', { replace: true })
  }
</script>

<main class="ganti">
  <form class="card" onsubmit={simpan} novalidate>
    <div class="card__body">
      <h1>Ganti password</h1>
      <p class="mb-16">{auth.user?.nama}, password sementara harus diganti sebelum aplikasi dapat dipakai.</p>
      <div class="field">
        <label class="field__label" for="gp-lama">Password sementara</label>
        <input id="gp-lama" class="input" type={lihat ? 'text' : 'password'} autocomplete="current-password" bind:value={lama} />
      </div>
      <div class="field mt-16">
        <label class="field__label" for="gp-baru">Password baru</label>
        <input id="gp-baru" class="input" type={lihat ? 'text' : 'password'} autocomplete="new-password" bind:value={baru} />
        <span class="field__hint">Minimal {PANJANG_PASSWORD_MIN} karakter, memuat huruf dan angka.</span>
      </div>
      <div class="field mt-16">
        <label class="field__label" for="gp-ulang">Ulangi password baru</label>
        <input id="gp-ulang" class="input" type={lihat ? 'text' : 'password'} autocomplete="new-password" bind:value={ulang} />
      </div>
      <label class="cek"><input type="checkbox" bind:checked={lihat} /> Tampilkan password</label>
      {#if galat}<div class="note note--danger mt-8" role="alert">{galat}</div>{/if}
    </div>
    <div class="card__foot aksi">
      <button type="button" class="btn" onclick={keluar} disabled={menyimpan}>Keluar</button>
      <button type="submit" class="btn btn--primary" disabled={menyimpan}>{menyimpan ? 'Menyimpan…' : 'Ganti password'}</button>
    </div>
  </form>
</main>

<style>
  .ganti { max-width: 440px; margin: 0 auto; padding: 48px 16px; }
  h1 { margin: 0 0 8px; font-size: 20px; }
  .cek { display: flex; align-items: center; gap: 10px; min-height: 44px; margin-top: 8px; cursor: pointer; }
  .aksi { display: flex; justify-content: space-between; gap: 12px; }
  .aksi .btn { min-height: 44px; }
</style>

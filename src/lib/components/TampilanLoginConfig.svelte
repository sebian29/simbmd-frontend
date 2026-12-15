<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { toast } from '$lib/stores/toast.svelte'
  import {
    LEBAR_LATAR_MAKS, PANJANG_DESKRIPSI_MAKS, PANJANG_JUDUL_MAKS, TAMPILAN_LOGIN_BAWAAN,
    UKURAN_LATAR_ASLI_MAKS, UKURAN_LOGO_LOGIN_MAKS, galatTampilanLogin, type TampilanLogin,
  } from '$lib/tampilan-login'

  const JENIS = ['image/png', 'image/jpeg', 'image/webp']

  let isi = $state<TampilanLogin>()
  let galatMuat = $state('')
  let galat = $state<string[]>([])
  let menyimpan = $state(false)
  let berkasLogo = $state<HTMLInputElement>()
  let berkasLatar = $state<HTMLInputElement>()

  const pesan = (err: unknown) => (err as { messageForUser?: string }).messageForUser ?? 'Permintaan gagal. Coba lagi.'

  const muat = async () => {
    galatMuat = ''
    try {
      isi = await api.settings.login()
    } catch (err) {
      galatMuat = pesan(err)
    }
  }
  onMount(muat)

  const bacaBerkas = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(new Error('Berkas tidak dapat dibaca.'))
      reader.readAsDataURL(file)
    })

  /** Foto kamera bisa belasan MB; diperkecil agar halaman login tetap cepat dimuat. */
  const perkecil = async (file: File) => {
    const gambar = new Image()
    gambar.src = await bacaBerkas(file)
    await gambar.decode()
    const skala = Math.min(1, LEBAR_LATAR_MAKS / gambar.naturalWidth)
    const kanvas = document.createElement('canvas')
    kanvas.width = Math.round(gambar.naturalWidth * skala)
    kanvas.height = Math.round(gambar.naturalHeight * skala)
    kanvas.getContext('2d')!.drawImage(gambar, 0, 0, kanvas.width, kanvas.height)
    return kanvas.toDataURL('image/jpeg', 0.82)
  }

  const pilih = async (bidang: 'logo' | 'latar', input: HTMLInputElement) => {
    const file = input.files?.[0]
    if (!file || !isi) return
    galat = []
    const maks = bidang === 'logo' ? UKURAN_LOGO_LOGIN_MAKS : UKURAN_LATAR_ASLI_MAKS
    if (!JENIS.includes(file.type)) galat = ['Berkas harus PNG, JPG, atau WEBP.']
    else if (file.size > maks) galat = [bidang === 'logo' ? 'Ukuran logo maksimal 512 KB.' : 'Ukuran gambar latar maksimal 8 MB.']
    if (galat.length) {
      input.value = ''
      return
    }
    try {
      isi[bidang] = bidang === 'logo' ? await bacaBerkas(file) : await perkecil(file)
    } catch {
      galat = ['Gambar tidak dapat dibaca.']
      input.value = ''
    }
  }

  const hapus = (bidang: 'logo' | 'latar') => {
    if (!isi) return
    isi[bidang] = null
    const input = bidang === 'logo' ? berkasLogo : berkasLatar
    if (input) input.value = ''
  }

  const kirim = async (data: TampilanLogin, sukses: string) => {
    galat = galatTampilanLogin(data)
    if (galat.length) return
    menyimpan = true
    try {
      isi = await api.settings.saveLogin(data)
      if (berkasLogo) berkasLogo.value = ''
      if (berkasLatar) berkasLatar.value = ''
      toast.success(sukses)
    } catch (err) {
      galat = [pesan(err)]
    } finally {
      menyimpan = false
    }
  }

  const simpan = (event: SubmitEvent) => {
    event.preventDefault()
    if (isi && !menyimpan) kirim($state.snapshot(isi), 'Halaman login diperbarui.')
  }
</script>

<div class="card mb-16">
  <div class="card__head">
    <div>
      <div class="card__title">Halaman Login</div>
      <div class="card__sub">Logo, gambar latar, dan teks sambutan. Terlihat oleh siapa pun yang membuka aplikasi.</div>
    </div>
  </div>
  <div class="card__body">
    {#if galatMuat}
      <div class="note note--danger" role="alert">{galatMuat}</div>
      <button class="btn mt-8" onclick={muat}>Muat ulang</button>
    {:else if !isi}
      <p class="text-muted" role="status">Memuat konfigurasi…</p>
    {:else}
      <form onsubmit={simpan} novalidate>
        <div class="form-grid">
          <div class="field">
            <label class="field__label" for="lgn-logo">Logo</label>
            <input id="lgn-logo" bind:this={berkasLogo} class="input" type="file" accept={JENIS.join(',')} onchange={(e) => pilih('logo', e.currentTarget)} />
            <span class="field__hint">Maksimal 512 KB. Jika kosong, logo daerah dari identitas instansi yang dipakai.</span>
            {#if isi.logo}
              <div class="pratinjau">
                <img class="pratinjau__logo" src={isi.logo} alt="Pratinjau logo" />
                <button type="button" class="btn btn--sm hapus" onclick={() => hapus('logo')}>Hapus logo</button>
              </div>
            {/if}
          </div>
          <div class="field">
            <label class="field__label" for="lgn-latar">Gambar latar</label>
            <input id="lgn-latar" bind:this={berkasLatar} class="input" type="file" accept={JENIS.join(',')} onchange={(e) => pilih('latar', e.currentTarget)} />
            <span class="field__hint">Maksimal 8 MB, disimpan selebar paling besar {LEBAR_LATAR_MAKS} piksel. Gambar digelapkan agar teks tetap terbaca.</span>
            {#if isi.latar}
              <div class="pratinjau">
                <img class="pratinjau__latar" src={isi.latar} alt="Pratinjau latar" />
                <button type="button" class="btn btn--sm hapus" onclick={() => hapus('latar')}>Hapus latar</button>
              </div>
            {/if}
          </div>
          <div class="field span-2">
            <label class="field__label" for="lgn-judul">Judul sambutan</label>
            <input id="lgn-judul" class="input" maxlength={PANJANG_JUDUL_MAKS} placeholder="Kelola Barang Milik Daerah secara tertib dan akuntabel." bind:value={isi.judul} />
          </div>
          <div class="field span-2">
            <label class="field__label" for="lgn-deskripsi">Deskripsi</label>
            <textarea id="lgn-deskripsi" class="textarea" rows="3" maxlength={PANJANG_DESKRIPSI_MAKS} placeholder="Kosongkan untuk memakai teks bawaan" bind:value={isi.deskripsi}></textarea>
          </div>
        </div>
        {#if galat.length}
          <div class="note note--danger mt-16" role="alert">
            <ul>{#each galat as g (g)}<li>{g}</li>{/each}</ul>
          </div>
        {/if}
        <div class="row row--wrap gap-8 mt-16">
          <button class="btn btn--primary" type="submit" disabled={menyimpan}>{menyimpan ? 'Menyimpan…' : 'Simpan halaman login'}</button>
          <button class="btn" type="button" disabled={menyimpan} onclick={() => kirim({ ...TAMPILAN_LOGIN_BAWAAN }, 'Halaman login kembali ke bawaan.')}>Kembalikan bawaan</button>
        </div>
      </form>
    {/if}
  </div>
</div>

<style>
  .pratinjau { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 6px; }
  .pratinjau__logo { width: 56px; height: 56px; object-fit: contain; border: 1px solid var(--border); border-radius: var(--radius-sm); }
  .pratinjau__latar { width: 160px; height: 90px; object-fit: cover; border-radius: var(--radius-sm); }
  .hapus { min-height: 44px; }
</style>

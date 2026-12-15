<script lang="ts">
  import CurrencyInput from '$lib/components/CurrencyInput.svelte'
  import { tick } from 'svelte'
  import { api } from '$lib/api'
  import { config } from '$lib/config'
  import { instansi } from '$lib/stores/instansi.svelte'
  import { router } from '$lib/router.svelte'
  import { matriksBawaan, KIB_PEMELIHARAAN, galatMatriks } from '$lib/pemeliharaan'
  import { DEFAULT_KOMPTABILITAS_CONFIG } from '$lib/utils/komptabilitas'
  import {
    KIB_REF, KODEFIKASI_LEVEL_LABEL, KODEFIKASI_LEVEL_ORDER, KOMPTABILITAS_LABEL,
    type KibCode, type KodefikasiLevel, type SkpdCreate,
  } from '$lib/types'
  import {
    akunKosong, alamatLengkap, galatDaftarAkun, galatPejabat, galatProfil, galatTahunAnggaran,
    namaPemerintah, pejabatKosong, profilKosong,
  } from '$lib/setup'
  import { formatRupiah } from '$lib/utils/format'
  import AkunFields from '$lib/components/AkunFields.svelte'
  import InstansiFields from '$lib/components/InstansiFields.svelte'
  import PejabatFields from '$lib/components/PejabatFields.svelte'
  import MatriksPemeliharaan from '$lib/components/MatriksPemeliharaan.svelte'
  import KopSurat from '$lib/components/KopSurat.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import SkpdSetup from '$lib/components/SkpdSetup.svelte'
  import { galatImpor, type BarisImpor } from '$lib/impor'

  const LANGKAH = ['Aktivasi', 'Akun pengelola', 'Identitas daerah', 'Pejabat', 'SKPD', 'Pembukuan', 'Tinjau dan aktifkan']
  const TERAKHIR = LANGKAH.length - 1
  const MODE = ['OTOMATIS', 'INTRAKOMPTABEL', 'EKSTRAKOMPTABEL'] as const
  const tahunIni = new Date().getFullYear()

  const awal = () => ({
    langkah: 1,
    pakaiAdmin: true,
    superAdmin: akunKosong(),
    adminBmd: akunKosong(),
    instansi: profilKosong(),
    pejabat: pejabatKosong(),
    skpd: [] as SkpdCreate[],
    tahunAnggaran: tahunIni,
    ambangNilai: DEFAULT_KOMPTABILITAS_CONFIG.ambangNilai,
    aturan: { ...DEFAULT_KOMPTABILITAS_CONFIG.aturan },
    matriks: matriksBawaan(),
    levelUmurEkonomis: 'RINCIAN_OBJEK' as KodefikasiLevel,
  })

  /** Draf tidak memuat password maupun kode aktivasi. */
  const muatDraf = (): ReturnType<typeof awal> => {
    try {
      const raw = localStorage.getItem(config.storageKeys.setupDraft)
      if (!raw) return awal()
      const d = JSON.parse(raw)
      return {
        ...awal(), ...d,
        superAdmin: { ...akunKosong(), ...d.superAdmin },
        adminBmd: { ...akunKosong(), ...d.adminBmd },
      }
    } catch {
      return awal()
    }
  }

  let data = $state(muatDraf())
  let kode = $state('')
  let aktif = $state(0)
  let galat = $state<string[]>([])
  let sibuk = $state(false)
  let drafGagal = $state(false)
  let judul = $state<HTMLHeadingElement>()
  let kotakGalat = $state<HTMLDivElement>()

  $effect(() => {
    const salinan = $state.snapshot(data)
    const tanpaSandi = {
      ...salinan,
      superAdmin: { ...salinan.superAdmin, password: '' },
      adminBmd: { ...salinan.adminBmd, password: '' },
    }
    if (!instansi.selesai) {
      try {
        localStorage.setItem(config.storageKeys.setupDraft, JSON.stringify(tanpaSandi))
        drafGagal = false
      } catch {
        drafGagal = true
      }
    }
  })

  $effect(() => {
    if (data.instansi.tingkat === 'PROVINSI') data.instansi.provinsi = data.instansi.namaDaerah
  })

  const periksa = (i: number): string[] => {
    if (i === 0) return kode.trim() ? [] : ['Kode aktivasi wajib diisi.']
    if (i === 1) return galatDaftarAkun(data.superAdmin, data.pakaiAdmin ? data.adminBmd : null)
    if (i === 2) return galatProfil(data.instansi)
    if (i === 3) return galatPejabat(data.pejabat)
    if (i === 4) return data.skpd.length ? galatImpor('skpd', data.skpd.map((s) => ({ ...s }) as BarisImpor)) : ['Tambahkan minimal satu SKPD.']
    if (i === 5) {
      const g = galatTahunAnggaran(Number(data.tahunAnggaran))
      if (data.ambangNilai === null || !(Number(data.ambangNilai) >= 0)) g.push('Ambang nilai harus nol atau lebih.')
      for (const kib of KIB_PEMELIHARAAN) {
        const pesan = galatMatriks(data.matriks[kib])
        if (pesan) g.push(`Matriks KIB ${kib}: ${pesan}`)
      }
      return g
    }
    return []
  }

  const buka = async (i: number) => {
    aktif = i
    if (i > 0) data.langkah = Math.max(data.langkah, i)
    galat = []
    await tick()
    judul?.focus()
  }

  const tampilkanGalat = async (pesan: string[]) => {
    galat = pesan
    await tick()
    kotakGalat?.focus()
  }

  const pesanApi = (err: unknown) => {
    const e = err as { detail?: string; messageForUser?: string }
    return [e.detail || e.messageForUser || 'Permintaan gagal. Coba lagi.']
  }

  const lanjut = async (event: SubmitEvent) => {
    event.preventDefault()
    if (sibuk) return
    const g = periksa(aktif)
    if (g.length) return tampilkanGalat(g)

    if (aktif === 0) {
      sibuk = true
      try {
        await api.setup.verifikasiKode(kode)
        // Draf dilanjutkan, tetapi password harus diisi ulang di langkah akun.
        await buka(data.superAdmin.password ? data.langkah : 1)
      } catch (err) {
        await tampilkanGalat(pesanApi(err))
      } finally {
        sibuk = false
      }
      return
    }
    if (aktif < TERAKHIR) return buka(aktif + 1)

    for (let i = 1; i < TERAKHIR; i++) {
      const pesan = periksa(i)
      if (pesan.length) {
        await buka(i)
        return tampilkanGalat(pesan)
      }
    }
    sibuk = true
    try {
      const isi = $state.snapshot(data)
      const status = await api.setup.selesaikan({
        kodeAktivasi: kode,
        superAdmin: isi.superAdmin,
        adminBmd: isi.pakaiAdmin ? isi.adminBmd : null,
        instansi: isi.instansi,
        pejabat: isi.pejabat,
        skpd: isi.skpd,
        tahunAnggaran: Number(isi.tahunAnggaran),
        komptabilitas: { ambangNilai: Number(isi.ambangNilai), aturan: isi.aturan, pemeliharaanMatriks: isi.matriks },
        levelUmurEkonomis: isi.levelUmurEkonomis,
      })
      instansi.terapkan(status)
      try {
        localStorage.removeItem(config.storageKeys.setupDraft)
      } catch {
        /* noop */
      }
      router.navigate('/login', { replace: true })
    } catch (err) {
      await tampilkanGalat(pesanApi(err))
    } finally {
      sibuk = false
    }
  }
</script>

<main class="setup">
  <header class="setup__kepala">
    <h1>Setup awal {config.appName}</h1>
    <p class="text-muted">Dilakukan sekali sebelum aplikasi dipakai. Isian bisa diubah lagi di Pengaturan.</p>
  </header>

  <div class="setup__isi">
    <nav class="setup__langkah" aria-label="Langkah setup">
      <p class="setup__hitung">Langkah {aktif + 1} dari {LANGKAH.length}</p>
      <ol>
        {#each LANGKAH as label, i (label)}
          <li>
            <button type="button" class:is-aktif={i === aktif} aria-current={i === aktif ? 'step' : undefined}
              disabled={sibuk || i > aktif} onclick={() => buka(i)}>
              <span class="setup__nomor">{#if i < aktif}<Icon name="check" size={13} />{:else}{i + 1}{/if}</span>
              {label}
            </button>
          </li>
        {/each}
      </ol>
    </nav>

    <form class="card" onsubmit={lanjut} novalidate>
      <div class="card__body">
        <h2 tabindex="-1" bind:this={judul}>{LANGKAH[aktif]}</h2>

        {#if aktif === 0}
          <p class="mb-16">Masukkan kode aktivasi dari pengelola server. Kode ini memastikan hanya pihak berwenang yang dapat membuat Super Admin.</p>
          <div class="field">
            <label class="field__label" for="kode">Kode aktivasi <span class="req">*</span></label>
            <input id="kode" class="input mono" autocomplete="off" bind:value={kode} />
            {#if config.useMock}<span class="field__hint">Mode mock: SIMBMD-AKTIVASI</span>{/if}
          </div>
        {:else if aktif === 1}
          <h3 class="section-title">Super Admin</h3>
          <AkunFields bind:akun={data.superAdmin} id="sa" />
          <label class="setup__cek">
            <input type="checkbox" bind:checked={data.pakaiAdmin} /> Buat akun Admin BMD sekarang
          </label>
          {#if data.pakaiAdmin}
            <h3 class="section-title">Admin BMD</h3>
            <AkunFields bind:akun={data.adminBmd} id="adm" />
          {:else}
            <p class="text-sm text-muted">Admin BMD bisa dibuat nanti di menu Pengguna.</p>
          {/if}
        {:else if aktif === 2}
          <InstansiFields bind:profil={data.instansi} />
          <h3 class="section-title mt-24">Pratinjau kop laporan tingkat daerah</h3>
          <div class="setup__kertas"><KopSurat profil={data.instansi} /></div>
        {:else if aktif === 3}
          <p class="mb-16">Pengelola Barang dan Pejabat Penatausahaan menjadi penanda tangan laporan tingkat daerah.</p>
          <PejabatFields bind:pejabat={data.pejabat} />
        {:else if aktif === 4}
          <SkpdSetup bind:daftar={data.skpd} />
        {:else if aktif === 5}
          <div class="form-grid">
            <div class="field">
              <label class="field__label" for="tahun">Tahun anggaran berjalan <span class="req">*</span></label>
              <input id="tahun" class="input" type="number" min={tahunIni - 1} max={tahunIni + 1} bind:value={data.tahunAnggaran} />
            </div>
            <div class="field">
              <label class="field__label" for="ambang">Ambang kapitalisasi (Rp) <span class="req">*</span></label>
              <CurrencyInput id="ambang" showTerbilang={false} bind:value={data.ambangNilai} />
            </div>
          </div>
          <h3 class="section-title mt-24">Aturan intrakomptabel per golongan</h3>
          <div class="form-grid">
            {#each Object.keys(KIB_REF) as code (code)}
              {@const kib = code as KibCode}
              <div class="field">
                <label class="field__label" for="aturan-{kib}">KIB {kib}: {KIB_REF[kib].nama}</label>
                <select id="aturan-{kib}" class="select" bind:value={data.aturan[kib]}>
                  {#each MODE as mode (mode)}
                    <option value={mode}>{mode === 'OTOMATIS' ? 'Otomatis menurut ambang' : KOMPTABILITAS_LABEL[mode]}</option>
                  {/each}
                </select>
              </div>
            {/each}
          </div>
          <h3 class="section-title mt-24">Umur ekonomis</h3>
          <div class="form-grid">
            <div class="field">
              <label class="field__label" for="level-umur">Level kodefikasi penentu umur ekonomis</label>
              <select id="level-umur" class="select" bind:value={data.levelUmurEkonomis}>
                {#each KODEFIKASI_LEVEL_ORDER as level (level)}
                  <option value={level}>{KODEFIKASI_LEVEL_LABEL[level]}</option>
                {/each}
              </select>
              <span class="field__hint">
                Umur ditetapkan per kode pada level ini. Kode yang lebih rinci mengikuti induknya. Nilai umur diisi di Pengaturan
                setelah aktivasi, dan level masih bisa diubah nanti.
              </span>
            </div>
          </div>
          <h3 class="section-title mt-24">Matriks pemeliharaan</h3>
          <p class="text-sm text-muted mb-16">Nilai bawaan hanya contoh. Sesuaikan dengan kebijakan akuntansi daerah.</p>
          <MatriksPemeliharaan bind:matriks={data.matriks} />
        {:else}
          <dl class="setup__ringkas">
            <dt>Super Admin</dt><dd>{data.superAdmin.nama} ({data.superAdmin.username})</dd>
            <dt>Admin BMD</dt><dd>{data.pakaiAdmin ? `${data.adminBmd.nama} (${data.adminBmd.username})` : 'Dibuat nanti'}</dd>
            <dt>Pemerintah daerah</dt><dd>{namaPemerintah(data.instansi)}</dd>
            <dt>Alamat</dt><dd>{alamatLengkap(data.instansi)}</dd>
            <dt>Kepala daerah</dt><dd>{data.pejabat.kepalaDaerahNama}</dd>
            <dt>Pengelola Barang</dt><dd>{data.pejabat.pengelolaNama}</dd>
            <dt>Pejabat Penatausahaan</dt><dd>{data.pejabat.penatausahaanNama}</dd>
            <dt>SKPD</dt><dd>{data.skpd.length} perangkat daerah</dd>
            <dt>Tahun anggaran</dt><dd>{data.tahunAnggaran}</dd>
            <dt>Ambang kapitalisasi</dt><dd>{formatRupiah(Number(data.ambangNilai) || 0)}</dd>
            <dt>Level umur ekonomis</dt><dd>{KODEFIKASI_LEVEL_LABEL[data.levelUmurEkonomis]}</dd>
          </dl>
          <div class="setup__kertas mt-16"><KopSurat profil={data.instansi} /></div>
        {/if}

        {#if galat.length}
          <div class="note note--danger mt-16" role="alert" tabindex="-1" bind:this={kotakGalat}>
            <Icon name="alert" />
            <ul class="setup__galat">{#each galat as pesan (pesan)}<li>{pesan}</li>{/each}</ul>
          </div>
        {/if}
      </div>

      <div class="card__foot setup__aksi">
        {#if aktif > 0}
          <button type="button" class="btn" onclick={() => buka(aktif - 1)} disabled={sibuk}>Kembali</button>
        {/if}
        <span class="text-xs text-muted setup__draf">
          {drafGagal ? 'Draf tidak dapat disimpan di perangkat ini.' : aktif > 0 ? 'Draf tersimpan di perangkat ini, tanpa password.' : ''}
        </span>
        <button class="btn btn--primary" type="submit" disabled={sibuk}>
          {#if sibuk}Memproses…{:else if aktif === 0}Periksa kode{:else if aktif === TERAKHIR}Aktifkan {config.appName}{:else}Simpan dan lanjut{/if}
        </button>
      </div>
    </form>
  </div>
</main>

<style>
  .setup { max-width: 1080px; margin: 0 auto; padding: 32px 16px 48px; }
  .setup__kepala { margin-bottom: 24px; }
  .setup__kepala h1 { margin: 0 0 4px; font-size: 24px; }
  .setup__isi { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 24px; align-items: start; }
  .setup__langkah ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .setup__langkah button {
    display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 8px 10px;
    border: 0; border-radius: var(--radius); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer;
  }
  .setup__langkah button:hover:not(:disabled) { text-decoration: underline; }
  .setup__langkah button:disabled { color: var(--muted); cursor: not-allowed; }
  .setup__langkah button.is-aktif { font-weight: 650; box-shadow: inset 0 0 0 2px var(--brand); }
  .setup__nomor { display: grid; place-items: center; flex: none; width: 24px; height: 24px; border: 1px solid currentColor; border-radius: 50%; font-size: 12px; }
  .setup__hitung { display: none; margin: 0; font-weight: 650; }
  h2 { margin: 0 0 16px; font-size: 18px; }
  h2:focus { outline: none; }
  .setup__cek { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 16px 0 8px; cursor: pointer; }
  .setup__kertas { background: #fff; border: 1px solid var(--border); border-radius: var(--radius); padding: 16px; }
  .setup__ringkas { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 8px 16px; margin: 0; overflow-wrap: anywhere; }
  .setup__ringkas dt { color: var(--muted); }
  .setup__ringkas dd { margin: 0; }
  .setup__galat { margin: 0; padding-left: 16px; }
  .setup__aksi { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
  .setup__aksi .btn { min-height: 44px; }
  .setup__draf { flex: 1; }
  @media (max-width: 760px) {
    .setup__isi { grid-template-columns: minmax(0, 1fr); gap: 12px; }
    .setup__langkah ol { display: none; }
    .setup__hitung { display: block; }
    .setup__ringkas { grid-template-columns: minmax(0, 1fr); gap: 2px; }
    .setup__ringkas dd { margin-bottom: 8px; }
  }
</style>

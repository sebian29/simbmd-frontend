<script lang="ts">
  import { auth } from '$lib/stores/auth.svelte'
  import { router } from '$lib/router.svelte'
  import { config } from '$lib/config'
  import Icon from '$lib/components/Icon.svelte'

  let username = $state('')
  let password = $state('')
  let remember = $state(true)
  let showPassword = $state(false)
  let error = $state('')

  const demoAccounts = [
    { label: 'Super Admin', user: 'admin', pass: 'admin123', meta: 'Akses penuh · BPKAD' },
    { label: 'Admin BMD', user: 'admin.bmd', pass: 'admin123', meta: 'Pengelola Aset Daerah · BPKAD' },
    { label: 'Pengurus Barang', user: 'pengurus', pass: 'pengurus123', meta: 'Operator SKPD' },
    { label: 'Kepala Disdik', user: 'kepala.disdik', pass: 'kepala123', meta: 'Approval tutup buku' },
    { label: 'Kepala SKPD', user: 'kepala.dpupr', pass: 'kepala123', meta: 'Approval SKPD' },
  ]

  const fill = (account: (typeof demoAccounts)[number]) => {
    username = account.user
    password = account.pass
    error = ''
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    error = ''
    if (!username.trim() || !password) {
      error = 'Username dan password wajib diisi.'
      return
    }
    const next = router.query.next
    const ok = await auth.login({ username: username.trim(), password, remember })
    if (ok) {
      router.navigate(next && next.startsWith('/') ? next : '/', { replace: true })
    } else {
      error = auth.error ?? 'Gagal masuk. Periksa kembali kredensial Anda.'
    }
  }
</script>

<div class="login">
  <aside class="login__aside">
    <div class="sidebar__brand" style="height:auto;padding:0;border:0">
      <div class="sidebar__logo" style="width:38px;height:38px">
        <Icon name="building" size={21} />
      </div>
      <div>
        <div class="sidebar__brand-name" style="font-size:17px">{config.appName}</div>
        <div class="sidebar__brand-sub">{config.instansi}</div>
      </div>
    </div>

    <div class="login__aside-content">
      <span class="login__badge">
        <Icon name="shield" size={13} /> Permendagri 47 Tahun 2021
      </span>
      <p class="login__title">Kelola Barang Milik Daerah secara <span>tertib dan akuntabel</span>.</p>
      <p class="login__desc">
        Satu platform terpadu untuk perencanaan, pengadaan, penatausahaan, pemanfaatan,
        pemeliharaan, hingga penghapusan aset daerah, lengkap dengan jejak audit.
      </p>

      <div class="login__features">
        <div class="login__feature">
          <span class="login__feature-icon"><Icon name="clipboard" size={14} /></span>
          Perencanaan RKBMD &amp; penganggaran aset
        </div>
        <div class="login__feature">
          <span class="login__feature-icon"><Icon name="archive" size={14} /></span>
          Kartu Inventaris Ruangan &amp; opname fisik
        </div>
        <div class="login__feature">
          <span class="login__feature-icon"><Icon name="shield" size={14} /></span>
          Pengamanan, pemeliharaan, dan penghapusan aset
        </div>
      </div>
    </div>

    <div class="login__foot">
      © {new Date().getFullYear()} {config.instansi} · SIMBMD v1.0
    </div>
  </aside>

  <section class="login__panel">
    <div class="login__box">
      <div class="login__mobile-brand">
        <div class="sidebar__logo"><Icon name="building" size={19} /></div>
        <div>
          <div class="sidebar__brand-name" style="color:var(--text)">{config.appName}</div>
          <div class="sidebar__brand-sub">{config.instansi}</div>
        </div>
      </div>

      <h1 style="font-size:24px">Masuk ke akun Anda</h1>
      <p class="text-muted text-sm" style="margin-top:6px;margin-bottom:24px">
        Gunakan akun dinas yang terdaftar pada sistem BMD.
      </p>

      {#if error}
        <div class="login-error" role="alert">
          <Icon name="alert" size={15} />
          <span>{error}</span>
        </div>
      {/if}

      {#if auth.alasanKeluar && !error}
        <div class="note note--warning mb-16" role="status">
          <Icon name="info" />
          <span>{auth.alasanKeluar}</span>
        </div>
      {/if}

      <form onsubmit={submit} novalidate>
        <div class="col gap-16">
          <div class="field">
            <label class="field__label" for="username">Username / NIP</label>
            <div class="input-group">
              <Icon name="user" />
              <input
                id="username"
                class="input"
                autocomplete="username"
                placeholder="mis. admin"
                bind:value={username}
              />
            </div>
          </div>

          <div class="field">
            <label class="field__label" for="password">Password</label>
            <div class="input-group">
              <Icon name="lock" />
              <input
                id="password"
                class="input"
                type={showPassword ? 'text' : 'password'}
                autocomplete="current-password"
                placeholder="••••••••"
                bind:value={password}
                style="padding-right:44px"
              />
              <button
                type="button"
                class="btn btn--ghost btn--icon btn--sm"
                style="position:absolute;right:3px"
                onclick={() => (showPassword = !showPassword)}
                aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
              >
                <Icon name={showPassword ? 'xCircle' : 'eye'} size={15} />
              </button>
            </div>
          </div>

          <div class="row row--between">
            <label class="checkbox">
              <input type="checkbox" bind:checked={remember} />
              Ingat saya
            </label>
            <a href="#/lupa-password" class="text-sm">Lupa password?</a>
          </div>

          <button class="btn btn--primary btn--lg btn--block" type="submit" disabled={auth.loading}>
            {#if auth.loading}
              <span class="spinner"></span> Memproses…
            {:else}
              <Icon name="logout" size={16} /> Masuk ke SIMBMD
            {/if}
          </button>
        </div>
      </form>

      {#if config.useMock && !config.mockSetup}
        <div class="mt-24">
          <div class="row row--between" style="margin-bottom:8px">
            <span class="section-title" style="margin:0">Akun demo</span>
            <span class="badge badge--warning badge--sm">Mode mock</span>
          </div>
          <div class="col gap-8">
            {#each demoAccounts as account (account.user)}
              <button type="button" class="demo-account" onclick={() => fill(account)}>
                <span>
                  <span class="demo-account__label">{account.label}</span><br />
                  <span class="demo-account__meta">{account.meta} · {account.user}</span>
                </span>
                <span class="badge badge--outline badge--sm">Isi</span>
              </button>
            {/each}
          </div>
          <p class="text-xs text-muted" style="margin-top:10px">
            Data demo aktif. Set <code class="mono">VITE_USE_MOCK=false</code> untuk terhubung ke backend Spring Boot.
          </p>
        </div>
      {:else if !config.useMock}
        <div class="note mt-24">
          <Icon name="info" />
          <span>Sistem terhubung ke API <span class="mono">{config.apiUrl}</span></span>
        </div>
      {/if}
    </div>
  </section>
</div>

<style>
  .spinner {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-right-color: transparent;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }
</style>

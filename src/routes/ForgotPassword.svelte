<script lang="ts">
  import { config } from '$lib/config'
  import { users } from '$lib/mock/db'
  import Icon from '$lib/components/Icon.svelte'

  let identifier = $state('')
  let loading = $state(false)
  let error = $state('')
  let submitted = $state(false)
  let matchedUser = $state<(typeof users)[number] | null>(null)

  const handleDemoFill = () => {
    identifier = 'admin.bmd'
    error = ''
  }

  const submit = async (event: SubmitEvent) => {
    event.preventDefault()
    error = ''
    const q = identifier.trim().toLowerCase()

    if (!q) {
      error = 'Harap masukkan Username, NIP, atau Email kedinasan Anda.'
      return
    }

    loading = true

    // Simulasi verifikasi pangkalan data akun dinas
    setTimeout(() => {
      const user = users.find(
        (u) =>
          u.username.toLowerCase() === q ||
          u.nip.toLowerCase() === q ||
          u.email.toLowerCase() === q,
      )

      if (user) {
        matchedUser = user
        submitted = true
      } else {
        error = 'Akun atau NIP tidak ditemukan pada pangkalan data SIMBMD. Periksa kembali atau hubungi Administrator BPKAD.'
      }
      loading = false
    }, 600)
  }

  const resetForm = () => {
    submitted = false
    identifier = ''
    matchedUser = null
    error = ''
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
      <p class="login__title">Pemulihan <span>akun kedinasan</span>.</p>
      <p class="login__desc">
        Gunakan prosedur pemulihan kata sandi untuk mendapatkan kembali akses ke sistem pengelolaan Barang Milik Daerah.
      </p>

      <div class="login__features">
        <div class="login__feature">
          <span class="login__feature-icon"><Icon name="user" size={14} /></span>
          Verifikasi identitas berbasis NIP / Username dinas
        </div>
        <div class="login__feature">
          <span class="login__feature-icon"><Icon name="key" size={14} /></span>
          Instruksi reset ditujukan ke email dinas yang terdaftar
        </div>
        <div class="login__feature">
          <span class="login__feature-icon"><Icon name="shield" size={14} /></span>
          Administrator BPKAD dapat membantu bila akun tidak ditemukan
        </div>
      </div>
    </div>

    <div class="login__foot">
      © {new Date().getFullYear()} {config.instansi} · Layanan Administrasi BMD
    </div>
  </aside>

  <section class="login__panel">
    <div class="login__box">
      <a href="#/login" class="back-link mb-16">
        <Icon name="arrowLeft" size={16} />
        <span>Kembali ke halaman masuk</span>
      </a>

      {#if !config.useMock}
        <h1 style="font-size:24px;margin-top:8px">Lupa Kata Sandi?</h1>
        <p class="text-muted text-sm" style="margin-top:6px;margin-bottom:24px">
          Reset kata sandi mandiri belum tersedia. Hubungi Administrator Pengelola BMD BPKAD.
        </p>
      {:else if !submitted}
        <h1 style="font-size:24px;margin-top:8px">Lupa Kata Sandi?</h1>
        <p class="text-muted text-sm" style="margin-top:6px;margin-bottom:24px">
          Masukkan Username, NIP, atau alamat email dinas Anda yang terdaftar pada sistem SIMBMD.
        </p>

        {#if error}
          <div class="login-error" role="alert">
            <Icon name="alert" size={15} />
            <span>{error}</span>
          </div>
        {/if}

        <form onsubmit={submit} novalidate>
          <div class="col gap-16">
            <div class="field">
              <label class="field__label" for="identifier">Username, NIP, atau Email Dinas</label>
              <div class="input-group">
                <Icon name="user" />
                <input
                  id="identifier"
                  class="input"
                  autocomplete="username"
                  placeholder="mis. admin.bmd atau 197505101999032004"
                  bind:value={identifier}
                  disabled={loading}
                />
              </div>
              <span class="field__hint">Instruksi reset akan dikirimkan ke email terdaftar Anda.</span>
            </div>

            <button class="btn btn--primary btn--lg btn--block" type="submit" disabled={loading}>
              {#if loading}
                <span class="spinner"></span> Memverifikasi data...
              {:else}
                <Icon name="key" size={16} /> Kirim Tautan Reset
              {/if}
            </button>
          </div>
        </form>

        <div class="card card__body mt-24" style="background:var(--surface-2);border-style:dashed">
          <div class="row row--between" style="margin-bottom:6px">
            <span class="strong text-xs">Uji Coba Demo Akun</span>
            <span class="badge badge--brand badge--sm">Admin BMD</span>
          </div>
          <p class="text-xs text-muted" style="margin-bottom:10px">
            Klik tombol di bawah untuk mengisi identitas akun <strong>Admin BMD (Hj. Nurhayati)</strong> secara cepat:
          </p>
          <button type="button" class="btn btn--sm btn--block btn--ghost" onclick={handleDemoFill}>
            <Icon name="user" size={14} /> Gunakan Akun Demo: admin.bmd
          </button>
        </div>

        <div class="help-box mt-24">
          <Icon name="info" size={15} />
          <span>
            Mengalami kendala akun atau nomor NIP tidak aktif? Hubungi Administrator Pengelola BMD BPKAD melalui (022) 87654321 ext. 104.
          </span>
        </div>
      {:else}
        <!-- Tampilan Sukses Pengiriman Tautan Reset -->
        <div class="success-box">
          <div class="success-icon">
            <Icon name="checkCircle" size={32} />
          </div>
          <h1 style="font-size:22px;margin:12px 0 6px 0">Akun Ditemukan</h1>
          <p class="text-muted text-sm">
            Mode demo: tidak ada email yang benar-benar dikirim. Akun yang cocok:
          </p>

          <div class="user-card mt-16 mb-20">
            <div class="strong text-base">{matchedUser?.nama}</div>
            <div class="text-sm mono text-muted mt-2">NIP: {matchedUser?.nip}</div>
            <div class="email-highlight mt-6">
              <Icon name="file" size={14} />
              <strong>{matchedUser?.email}</strong>
            </div>
          </div>

          <div class="col gap-10">
            <a href="#/login" class="btn btn--primary btn--lg btn--block">
              <Icon name="arrowLeft" size={16} /> Kembali ke Halaman Masuk
            </a>
            <button type="button" class="btn btn--ghost btn--sm btn--block" onclick={resetForm}>
              Kirim ulang untuk akun lain
            </button>
          </div>
        </div>
      {/if}
    </div>
  </section>
</div>

<style>
  .back-link {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    color: var(--muted);
    text-decoration: none;
    transition: color var(--transition);
  }
  .back-link:hover {
    color: var(--brand);
  }

  .help-box {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 12px;
    background: var(--surface-2);
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    font-size: 11.5px;
    color: var(--muted);
    line-height: 1.45;
  }
  .help-box :global(svg) {
    flex-shrink: 0;
    margin-top: 1px;
    color: var(--info);
  }

  .success-box {
    text-align: center;
  }

  .success-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 60px;
    height: 60px;
    border-radius: 50%;
    background: var(--success-soft);
    color: var(--success);
    margin-bottom: 4px;
  }

  .user-card {
    padding: 14px;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    border: 1px solid var(--border);
  }

  .email-highlight {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: var(--surface);
    padding: 4px 10px;
    border-radius: var(--radius-pill);
    border: 1px solid var(--border-strong);
    color: var(--brand);
    font-size: 13px;
  }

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

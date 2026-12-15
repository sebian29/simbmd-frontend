<script lang="ts">
  import IdentitasInstansi from '$lib/components/IdentitasInstansi.svelte'
  import TampilanLoginConfig from '$lib/components/TampilanLoginConfig.svelte'
  import AturanUmurEkonomis from '$lib/components/AturanUmurEkonomis.svelte'
  import { canAddMasterData } from '$lib/master-data-permissions'
  import { config, runtime } from '$lib/config'
  import { VERSI } from '$lib/bantuan'
  import Modal from '$lib/components/Modal.svelte'
  import { instansi } from '$lib/stores/instansi.svelte'
  import { api } from '$lib/api'
  import { auth } from '$lib/stores/auth.svelte'
  import { theme } from '$lib/stores/theme.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { router } from '$lib/router.svelte'
  import { ROLE_LABEL } from '$lib/types'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'

  let testing = $state(false)
  let testResult = $state<{ ok: boolean; ms: number; message: string; detail?: string } | null>(null)
  const bolehUbah = $derived(canAddMasterData(auth.user?.role))
  let konfirmasiKosong = $state(false)
  let mengosongkan = $state(false)

  const kosongkanDatabase = async () => {
    mengosongkan = true
    try {
      await api.settings.kosongkanData()
      runtime.dataDikosongkan = true
      localStorage.removeItem(config.storageKeys.setupDraft)
      konfirmasiKosong = false
      toast.success('Database dikosongkan. Lakukan setup awal kembali.')
      // Status setup yang baru membuat penjaga rute membuang sesi dan membuka wizard.
      await instansi.muat()
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Database gagal dikosongkan.')
    } finally {
      mengosongkan = false
    }
  }

  const envSnippet = `# .env.local
VITE_API_BASE_URL=${config.apiBaseUrl || 'http://localhost:8080'}
VITE_API_PREFIX=${config.apiPrefix}
VITE_USE_MOCK=${config.useMock}
VITE_REQUEST_TIMEOUT=${config.requestTimeout}
VITE_AUTH_MODE=${config.authMode}
VITE_WITH_CREDENTIALS=${config.withCredentials}
VITE_RESPONSE_ENVELOPE=${config.envelope}`

  const springSnippet = `# application.yml, Spring Boot 4
spring:
  application:
    name: simbmd-api
  datasource:
    url: jdbc:postgresql://localhost:5432/simbmd
    username: simbmd
    password: \${DB_PASSWORD}
  jpa:
    hibernate:
      ddl-auto: validate
    open-in-view: false
  data:
    web:
      pageable:
        serialization-mode: paged-model
        default-page-size: 10
        max-page-size: 100

server:
  port: 8080
  servlet:
    context-path: /

# Format respons paginasi (Spring Data PagedModel):
# {
#   "content": [ ... ],
#   "page": { "size": 10, "number": 0,
#             "totalElements": 148, "totalPages": 15 }
# }`

  const corsSnippet = `// CORS hanya diperlukan bila frontend & backend beda origin.
// Saat dev, Vite proxy (/api) sudah meneruskan request ke :8080.
@Configuration
class WebConfig implements WebMvcConfigurer {

  @Override
  public void addCorsMappings(CorsRegistry registry) {
    registry.addMapping("/api/**")
        .allowedOrigins("http://localhost:5173")
        .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
        .allowedHeaders("*")
        .exposedHeaders("Location")
        .maxAge(3600);
  }
}`

  const errorSnippet = `// Error ditangani ProblemDetail (RFC 9457), otomatis di Spring Boot 4
{
  "type": "about:blank",
  "title": "Data tidak valid",
  "status": 400,
  "detail": "Nilai perolehan harus lebih dari 0",
  "instance": "/api/v1/assets",
  "errors": [
    { "field": "nilaiPerolehan",
      "defaultMessage": "harus lebih dari 0" }
  ]
}`

  const endpoints = [
    { method: 'GET', path: '/health', desc: 'Kesehatan backend (uptime, versi, database, mode)' },
    { method: 'GET', path: '/meta', desc: 'Meta aplikasi (nama, tahun anggaran, waktu server)' },
    { method: 'GET', path: '/settings/login', desc: 'Logo, latar, dan teks halaman login (tanpa token)' },
    { method: 'PUT', path: '/settings/login', desc: 'Simpan tampilan halaman login (Super Admin, Admin BMD)' },
    { method: 'POST', path: '/auth/login', desc: 'Autentikasi, mengembalikan access & refresh token' },
    { method: 'POST', path: '/auth/refresh', desc: 'Perbarui access token' },
    { method: 'GET', path: '/auth/me', desc: 'Profil pengguna aktif' },
    { method: 'GET', path: '/dashboard/summary', desc: 'Agregat dashboard' },
    { method: 'GET', path: '/assets', desc: 'Daftar aset (paginasi + filter)' },
    { method: 'GET', path: '/assets/{id}', desc: 'Detail aset' },
    { method: 'POST', path: '/assets', desc: 'Tambah aset' },
    { method: 'PUT', path: '/assets/{id}', desc: 'Ubah aset' },
    { method: 'DELETE', path: '/assets/{id}', desc: 'Hapus aset' },
    { method: 'GET', path: '/assets/{id}/mutations', desc: 'Riwayat mutasi aset' },
    { method: 'POST', path: '/assets/{id}/documents', desc: 'Unggah dokumen aset (foto, BAST, dll.)' },
    { method: 'GET', path: '/rkbmds', desc: 'Daftar usulan RKBMD' },
    { method: 'POST', path: '/rkbmds', desc: 'Buat usulan RKBMD' },
    { method: 'PATCH', path: '/rkbmds/{id}/status', desc: 'Ubah status usulan' },
    { method: 'GET', path: '/procurements', desc: 'Daftar pengadaan' },
    { method: 'GET', path: '/utilizations', desc: 'Daftar pemanfaatan' },
    { method: 'GET', path: '/maintenances', desc: 'Daftar pemeliharaan' },
    { method: 'GET', path: '/disposals', desc: 'Daftar penghapusan' },
    { method: 'GET', path: '/inventory/rooms', desc: 'Kartu inventaris ruangan' },
    { method: 'GET', path: '/inventory/rooms/{id}', desc: 'Detail KIR per ruangan' },
    { method: 'GET', path: '/inventory/opname', desc: 'Sesi opname fisik' },
    { method: 'POST', path: '/inventory/opname', desc: 'Buat sesi opname' },
    { method: 'PUT', path: '/inventory/opname/{id}/items/{assetId}', desc: 'Catat hasil pemeriksaan barang' },
    { method: 'POST', path: '/inventory/opname/{id}/selesai', desc: 'Selesaikan opname dan terapkan hasil' },
    { method: 'GET', path: '/master/skpd', desc: 'Referensi SKPD' },
    { method: 'GET', path: '/master/locations', desc: 'Referensi lokasi aset' },
    { method: 'GET', path: '/master/funding-sources', desc: 'Referensi sumber dana' },
    { method: 'GET', path: '/master/kib', desc: 'Referensi KIB (Klasifikasi Fisik)' },
    { method: 'GET', path: '/master/komptabilitas', desc: 'Ambang, aturan per KIB, dan matriks pemeliharaan' },
    { method: 'PUT', path: '/master/komptabilitas', desc: 'Perbarui konfigurasi komptabilitas' },
    { method: 'GET', path: '/kodefikasi-barang', desc: 'Daftar kodefikasi barang (Permendagri 108/2016)' },
    { method: 'GET', path: '/kodefikasi-barang/tree', desc: 'Pohon hierarki kodefikasi barang' },
    { method: 'GET', path: '/master/umur-ekonomis', desc: 'Aturan umur ekonomis per kodefikasi beserta proses hitung ulang terakhir' },
    { method: 'PUT', path: '/master/umur-ekonomis', desc: 'Simpan aturan umur ekonomis; memulai hitung ulang penyusutan di latar belakang' },
    { method: 'GET', path: '/master/umur-ekonomis/proses', desc: 'Progres hitung ulang penyusutan (persen dan estimasi selesai)' },
    { method: 'GET', path: '/kodefikasi-barang/levels', desc: 'Daftar tingkatan kodefikasi' },
    { method: 'GET', path: '/kodefikasi-barang/{id}', desc: 'Detail kodefikasi barang' },
    { method: 'POST', path: '/kodefikasi-barang', desc: 'Tambah kodefikasi barang' },
    { method: 'POST', path: '/kodefikasi-barang/import', desc: 'Impor kodefikasi dari Excel/CSV per batch; baris bermasalah dilaporkan' },
    { method: 'PUT', path: '/kodefikasi-barang/{id}', desc: 'Ubah kodefikasi barang' },
    { method: 'DELETE', path: '/kodefikasi-barang/{id}', desc: 'Hapus kodefikasi barang' },
    { method: 'GET', path: '/users', desc: 'Daftar pengguna' },
  ]

  const methodTone: Record<string, string> = {
    GET: 'info', POST: 'success', PUT: 'warning', PATCH: 'purple', DELETE: 'danger',
  }

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(`${label} disalin ke clipboard.`)
    } catch {
      toast.error('Gagal menyalin. Salin manual dari kotak kode.')
    }
  }

  const testConnection = async () => {
    testing = true
    testResult = null
    const started = performance.now()
    try {
      const health = await api.health()
      const ms = Math.round(performance.now() - started)
      testResult = {
        ok: health.status === 'UP',
        ms,
        message: health.status === 'UP' ? 'Backend merespons dengan baik' : `Status: ${health.status}`,
        detail: [health.version ? `versi ${health.version}` : '', health.database, health.mode ? `mode ${health.mode}` : '']
          .filter(Boolean)
          .join(' · '),
      }
      toast.success(`Koneksi berhasil (${ms} ms).`)
    } catch (err) {
      const ms = Math.round(performance.now() - started)
      testResult = {
        ok: false,
        ms,
        message: (err as { messageForUser?: string }).messageForUser ?? 'Tidak dapat terhubung ke backend',
      }
      toast.error('Uji koneksi gagal.')
    } finally {
      testing = false
    }
  }

  const resetDemo = () => {
    try {
      for (const key of Object.values(config.storageKeys)) {
        localStorage.removeItem(key)
        sessionStorage.removeItem(key)
      }
    } catch {
      /* noop */
    }
    auth.clearSession()
    router.navigate('/login', { replace: true })
    toast.info('Sesi dan preferensi lokal dibersihkan.')
  }
</script>

<PageHeader
  title="Pengaturan"
  subtitle="Konfigurasi aplikasi, koneksi backend, dan preferensi tampilan"
  icon="settings"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pengaturan' }]}
>
  <button class="btn btn--sm" onclick={testConnection} disabled={testing}>
    <Icon name="wifi" size={15} /> {testing ? 'Menguji…' : 'Uji Koneksi'}
  </button>
</PageHeader>

{#if auth.hasRole('SUPER_ADMIN', 'ADMIN_BMD')}
  <IdentitasInstansi />
  <TampilanLoginConfig />
{/if}

<div class="dash-grid dash-grid--equal mb-16">
  <div class="card">
    <div class="card__head">
      <div>
        <div class="card__title">Koneksi Backend</div>
        <div class="card__sub">Spring Boot 4 REST API</div>
      </div>
      <span class="badge badge--{config.useMock ? 'warning' : 'success'} badge--dot badge--sm">
        {config.useMock ? 'Mode demo (mock)' : 'Terhubung API'}
      </span>
    </div>
    <div class="card__body">
      <div class="kv mb-16">
        <div class="kv__item">
          <div class="kv__label">Base URL</div>
          <div class="kv__value mono">{config.apiBaseUrl || '(same-origin / proxy Vite)'}</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">API Prefix</div>
          <div class="kv__value mono">{config.apiPrefix}</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Endpoint Aktif</div>
          <div class="kv__value mono text-sm">{config.apiUrl}</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Timeout</div>
          <div class="kv__value">{config.requestTimeout / 1000} detik</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Autentikasi</div>
          <div class="kv__value">{config.authMode === 'jwt' ? 'Bearer JWT' : 'Session cookie'}</div>
        </div>
        <div class="kv__item">
          <div class="kv__label">Envelope Respons</div>
          <div class="kv__value">{config.envelope}</div>
        </div>
      </div>

      {#if testResult}
        <div class="note" class:note--danger={!testResult.ok} style="margin-bottom:14px">
          <Icon name={testResult.ok ? 'checkCircle' : 'alert'} />
          <div class="grow">
            <div class="strong">{testResult.message}</div>
            <div class="text-xs">
              {testResult.ms} ms{testResult.detail ? ` · ${testResult.detail}` : ''}
            </div>
          </div>
        </div>
      {/if}

      <div class="row gap-8">
        <button class="btn btn--primary btn--sm" onclick={testConnection} disabled={testing}>
          <Icon name="refresh" size={14} /> {testing ? 'Menguji koneksi…' : 'Uji koneksi sekarang'}
        </button>
        <a class="btn btn--ghost btn--sm" href={`${config.apiUrl}/health`} target="_blank" rel="noreferrer">
          <Icon name="external" size={14} /> Buka /health
        </a>
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card__head">
      <div>
        <div class="card__title">Variabel Environment</div>
        <div class="card__sub">Salin ke <span class="mono">.env.local</span> lalu jalankan ulang dev server</div>
      </div>
      <button class="btn btn--ghost btn--sm" onclick={() => copy(envSnippet, 'Konfigurasi')}>
        <Icon name="copy" size={14} /> Salin
      </button>
    </div>
    <div class="card__body">
      <pre class="code-block">{envSnippet}</pre>
      <div class="note mt-16">
        <Icon name="info" />
        <span>
          Set <span class="mono">VITE_USE_MOCK=false</span> untuk memakai backend asli.
          Saat development, biarkan <span class="mono">VITE_API_BASE_URL</span> kosong agar request
          diteruskan proxy Vite ke <span class="mono">{config.apiUrl.replace(config.apiPrefix, '') || 'localhost:8080'}</span>.
        </span>
      </div>
    </div>
  </div>
</div>

<div class="card mb-16">
  <div class="card__head">
    <div>
      <div class="card__title">Integrasi Spring Boot 4</div>
      <div class="card__sub">Konfigurasi yang perlu disiapkan di sisi backend</div>
    </div>
    <span class="badge badge--outline badge--sm">application.yml</span>
  </div>
  <div class="card__body">
    <div class="dash-grid dash-grid--equal">
      <div>
        <div class="section-title">Konfigurasi aplikasi</div>
        <pre class="code-block">{springSnippet}</pre>
      </div>
      <div class="col gap-16">
        <div>
          <div class="section-title">CORS (bila beda origin)</div>
          <pre class="code-block">{corsSnippet}</pre>
        </div>
        <div>
          <div class="section-title">Format error</div>
          <pre class="code-block">{errorSnippet}</pre>
        </div>
      </div>
    </div>
  </div>
</div>

<AturanUmurEkonomis {bolehUbah} />

<div class="card mb-16">
  <div class="card__head">
    <div>
      <div class="card__title">Endpoint yang Digunakan Frontend</div>
      <div class="card__sub">Kontrak API yang diharapkan oleh aplikasi ini</div>
    </div>
    <button class="btn btn--ghost btn--sm" onclick={() => copy(endpoints.map((e) => `${e.method} ${config.apiPrefix}${e.path}`).join('\n'), 'Daftar endpoint')}>
      <Icon name="copy" size={14} /> Salin daftar
    </button>
  </div>
  <div class="table-wrap">
    <table class="table table--compact">
      <thead>
        <tr><th style="width:80px">Metode</th><th>Path</th><th>Keterangan</th></tr>
      </thead>
      <tbody>
        {#each endpoints as endpoint (endpoint.method + endpoint.path)}
          <tr>
            <td><span class="badge badge--{methodTone[endpoint.method]} badge--sm">{endpoint.method}</span></td>
            <td class="mono">{config.apiPrefix}{endpoint.path}</td>
            <td class="text-sm">{endpoint.desc}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<div class="dash-grid dash-grid--equal">
  <div class="card">
    <div class="card__head">
      <div>
        <div class="card__title">Tampilan</div>
        <div class="card__sub">Preferensi disimpan pada perangkat ini</div>
      </div>
    </div>
    <div class="card__body">
      <div class="row gap-8">
        <button class="btn" class:btn--primary={theme.value === 'light'} aria-pressed={theme.value === 'light'} onclick={() => theme.apply('light')}>
          <Icon name="sun" size={15} /> Terang
        </button>
        <button class="btn" class:btn--primary={theme.value === 'dark'} aria-pressed={theme.value === 'dark'} onclick={() => theme.apply('dark')}>
          <Icon name="moon" size={15} /> Gelap
        </button>
      </div>
      <hr class="divider mt-16 mb-16" />
      <div class="row row--between">
        <div>
          <div class="strong" style="font-size:13px">Sesi aktif</div>
          <div class="text-xs text-muted">{auth.user?.nama} · {ROLE_LABEL[auth.user?.role ?? 'VIEWER']}</div>
        </div>
        <button class="btn btn--sm btn--danger-soft" onclick={async () => { await auth.logout(); router.navigate('/login', { replace: true }) }}>
          <Icon name="logout" size={14} /> Keluar
        </button>
      </div>
      <div class="text-xs text-muted mt-8 mono truncate">
        Token: {auth.accessToken ? `${auth.accessToken.slice(0, 22)}…` : 'tidak ada'}
      </div>
    </div>
  </div>

  <div class="card">
    <div class="card__head">
      <div>
        <div class="card__title">Data Demo &amp; Cache</div>
        <div class="card__sub">Bersihkan sesi dan preferensi lokal</div>
      </div>
    </div>
    <div class="card__body">
      <div class="note note--warning mb-16">
        <Icon name="alert" />
        <span>
          Pada mode demo, data aset disimpan di memori browser dan akan kembali ke kondisi awal
          setiap halaman dimuat ulang.
        </span>
      </div>
      <button class="btn btn--danger-soft" onclick={resetDemo}>
        <Icon name="refresh" size={15} /> Reset sesi &amp; preferensi
      </button>
      <div class="text-xs text-muted mt-16">
        Versi aplikasi {VERSI} · build {config.build.mode} · {config.build.dev ? 'development' : 'production'}
      </div>
    </div>
  </div>
</div>

{#if auth.user?.role === 'SUPER_ADMIN'}
  <section class="card mt-16 bahaya" aria-labelledby="judul-kosongkan">
    <div class="card__head">
      <div>
        <h2 class="card__title" id="judul-kosongkan">Kosongkan Database</h2>
        <div class="card__sub">Hanya Super Admin. Tindakan ini tidak dapat dibatalkan.</div>
      </div>
    </div>
    <div class="card__body row row--between row--wrap gap-12">
      <p class="bahaya__teks">Menghapus seluruh data dan akun, lalu membuka kembali setup awal aplikasi.</p>
      <button class="btn btn--danger" onclick={() => (konfirmasiKosong = true)}>
        <Icon name="trash" size={15} /> Kosongkan database
      </button>
    </div>
  </section>
{/if}

<Modal open={konfirmasiKosong} title="Kosongkan database?" onclose={() => !mengosongkan && (konfirmasiKosong = false)}>
  <div class="note note--danger mb-16">
    <Icon name="alert" /><span>Data yang dihapus tidak dapat dikembalikan.</span>
  </div>
  <p>Yang dihapus: aset dan dokumennya, master organisasi, lokasi, sumber dana, semua transaksi, identitas instansi, dan semua akun termasuk akun Anda.</p>
  <p class="mt-8">Kodefikasi barang tetap ada. Setup awal akan meminta kode aktivasi.</p>
  {#snippet footer()}
    <button class="btn" type="button" disabled={mengosongkan} onclick={() => (konfirmasiKosong = false)}>Tidak, batal</button>
    <button class="btn btn--danger" type="button" disabled={mengosongkan} onclick={kosongkanDatabase}>
      {mengosongkan ? 'Mengosongkan…' : 'Ya, kosongkan database'}
    </button>
  {/snippet}
</Modal>

<style>
  .bahaya { border-color: var(--danger); }
  .bahaya__teks { margin: 0; }
</style>

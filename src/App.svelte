<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import type { Component } from 'svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { theme } from '$lib/stores/theme.svelte'
  import { router, matchRoute } from '$lib/router.svelte'
  import { navGroups, findNavItem } from '$lib/nav'
  import { config } from '$lib/config'
  import { ROLE_LABEL } from '$lib/types'
  import { initials } from '$lib/utils/format'
  import Icon from '$lib/components/Icon.svelte'
  import NotificationMenu from '$lib/components/NotificationMenu.svelte'
  import ToastStack from '$lib/components/ToastStack.svelte'

  import { instansi } from '$lib/stores/instansi.svelte'
  import Setup from '$routes/setup/Setup.svelte'
  import GantiPassword from '$routes/GantiPassword.svelte'
  import Login from '$routes/Login.svelte'
  import ForgotPassword from '$routes/ForgotPassword.svelte'
  import Dashboard from '$routes/Dashboard.svelte'
  import AssetList from '$routes/assets/AssetList.svelte'
  import AssetDetail from '$routes/assets/AssetDetail.svelte'
  import AssetForm from '$routes/assets/AssetForm.svelte'
  import Planning from '$routes/planning/Planning.svelte'
  import CetakRkbmd from '$routes/planning/CetakRkbmd.svelte'
  import Procurement from '$routes/procurement/Procurement.svelte'
  import Utilization from '$routes/utilization/Utilization.svelte'
  import Maintenance from '$routes/maintenance/Maintenance.svelte'
  import Disposal from '$routes/disposal/Disposal.svelte'
  import Workflow from '$routes/workflow/Workflow.svelte'
  import WorkflowDetail from '$routes/workflow/WorkflowDetail.svelte'
  import Reklasifikasi from '$routes/reclass/Reklasifikasi.svelte'
  import Mutasi from '$routes/mutasi/Mutasi.svelte'
  import LabelAset from '$routes/reports/LabelAset.svelte'
  import Administration from '$routes/administration/Administration.svelte'
  import MasterData from '$routes/master/MasterData.svelte'
  import Komptabilitas from '$routes/master/Komptabilitas.svelte'
  import Laporan from '$routes/reports/Laporan.svelte'
  import Users from '$routes/users/Users.svelte'
  import Settings from '$routes/settings/Settings.svelte'
  import Bantuan from '$routes/help/Bantuan.svelte'
  import TurPanduan from '$lib/components/TurPanduan.svelte'
  import ImporAsetPanel from '$lib/components/ImporAsetPanel.svelte'
  import { imporAset } from '$lib/stores/impor-aset.svelte'
  import { tur } from '$lib/stores/tur.svelte'
  import { VERSI } from '$lib/bantuan'
  import NotFound from '$routes/NotFound.svelte'

  interface RouteDef {
    pattern: string
    component: Component<any>
  }

  const routes: RouteDef[] = [
    { pattern: '/', component: Dashboard },
    { pattern: '/aset', component: AssetList },
    { pattern: '/aset/baru', component: AssetForm },
    { pattern: '/aset/:id', component: AssetDetail },
    { pattern: '/aset/:id/ubah', component: AssetForm },
    { pattern: '/perencanaan', component: Planning },
    { pattern: '/perencanaan/cetak', component: CetakRkbmd },
    { pattern: '/pengadaan', component: Procurement },
    { pattern: '/pemanfaatan', component: Utilization },
    { pattern: '/pemeliharaan', component: Maintenance },
    { pattern: '/penghapusan', component: Disposal },
    { pattern: '/alur-kerja', component: Workflow },
    { pattern: '/alur-kerja/:module/:id', component: WorkflowDetail },
    { pattern: '/penatausahaan', component: Administration },
    { pattern: '/reklasifikasi', component: Reklasifikasi },
    { pattern: '/mutasi', component: Mutasi },
    { pattern: '/master', component: MasterData },
    { pattern: '/komptabilitas', component: Komptabilitas },
    { pattern: '/laporan', component: Laporan },
    { pattern: '/label-aset', component: LabelAset },
    { pattern: '/pengguna', component: Users },
    { pattern: '/pengaturan', component: Settings },
    { pattern: '/bantuan', component: Bantuan },
  ]

  const matched = $derived.by(() => {
    for (const route of routes) {
      const params = matchRoute(route.pattern, router.path)
      if (params) return { component: route.component, params }
    }
    return null
  })

  let collapsed = $state(false)
  let mobileOpen = $state(false)
  let globalQuery = $state('')

  const isActive = (path: string): boolean =>
    path === '/' ? router.path === '/' : router.path === path || router.path.startsWith(`${path}/`)

  const visibleNavGroups = $derived(
    navGroups
      .map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.roles || (auth.user ? item.roles.includes(auth.user.role) : false)),
      }))
      .filter((group) => group.items.length > 0),
  )

  const toggleCollapsed = () => {
    collapsed = !collapsed
    try {
      localStorage.setItem(config.storageKeys.sidebar, collapsed ? '1' : '0')
    } catch {
      /* noop */
    }
  }

  const submitSearch = (event: SubmitEvent) => {
    event.preventDefault()
    const q = globalQuery.trim()
    if (!q) return
    router.navigate('/aset', { query: { q } })
    globalQuery = ''
    mobileOpen = false
  }

  const logout = async () => {
    tur.selesai()
    await auth.logout()
    router.navigate('/login', { replace: true })
  }

  // Kemajuan pembuatan data contoh masif (0 sampai 1); hanya ada pada mode mock.
  let kemajuanData = $state(1)

  onMount(() => {
    window.addEventListener('simbmd:data', (e) => (kemajuanData = (e as CustomEvent<number>).detail))
    theme.init()
    router.init()
    auth.bootstrap()
    instansi.muat()
    try {
      collapsed = localStorage.getItem(config.storageKeys.sidebar) === '1'
    } catch {
      collapsed = false
    }
  })

  // Penjaga rute
  $effect(() => {
    if (!auth.ready || !instansi.siap) return
    if (!instansi.selesai) {
      // Sesi lama tidak berlaku untuk instalasi yang belum dikonfigurasi.
      if (auth.isAuthenticated) void auth.logout()
      if (router.path !== '/setup') router.navigate('/setup', { replace: true })
      return
    }
    if (router.path === '/setup') {
      router.navigate('/', { replace: true })
      return
    }
    const isPublic = router.path === '/login' || router.path === '/lupa-password'
    if (!auth.isAuthenticated && !isPublic) {
      // Tujuan disimpan agar tautan dari QR label tetap terbuka setelah masuk.
      const query = router.path === '/' ? undefined : { next: router.path }
      router.navigate('/login', { query, replace: true })
    } else if (auth.isAuthenticated && isPublic) {
      const next = router.query.next
      router.navigate(next?.startsWith('/') ? next : '/', { replace: true })
    }
  })

  // Pekerjaan impor milik akun yang sedang masuk; dibuang saat keluar.
  $effect(() => {
    if (auth.ready && !auth.isAuthenticated) untrack(() => imporAset.buang())
  })

  // Judul dokumen mengikuti halaman aktif
  $effect(() => {
    if (typeof document === 'undefined') return
    const found = findNavItem(router.path)
    document.title = found
      ? `${found.item.label} · ${config.appName}`
      : `${config.appName} · ${config.appLongName}`
  })
</script>

{#if !instansi.siap}
  <div class="boot-splash">
    <div class="sidebar__logo" style="width:44px;height:44px">
      <Icon name="building" size={24} />
    </div>
    {#if instansi.galat}
      <div role="alert">
        <p>{instansi.galat}</p>
        <button class="btn btn--primary" onclick={() => instansi.muat()}>Muat ulang status</button>
      </div>
    {:else}
      <div class="text-xs text-muted">Memuat konfigurasi…</div>
    {/if}
  </div>
{:else if !instansi.selesai}
  <Setup />
{:else if router.path === '/login'}
  <Login />
{:else if router.path === '/lupa-password'}
  <ForgotPassword />
{:else if !auth.isAuthenticated}
  <div class="boot-splash">
    <div class="sidebar__logo" style="width:44px;height:44px">
      <Icon name="building" size={24} />
    </div>
    <div>
      <div style="font-weight:700;font-size:15px">{config.appName}</div>
      <div class="text-xs text-muted">Memuat sesi…</div>
    </div>
  </div>
{:else if auth.user?.wajibGantiPassword}
  <GantiPassword />
{:else}
  <div class="app-shell" class:is-collapsed={collapsed} class:is-mobile-open={mobileOpen}>
    <aside class="sidebar">
      <a class="sidebar__brand" href="#/" onclick={() => (mobileOpen = false)}>
        <div class="sidebar__logo">
          {#if instansi.profil?.logo}
            <img src={instansi.profil.logo} alt="" width="28" height="28" style="object-fit:contain" />
          {:else}
            <Icon name="building" size={19} />
          {/if}
        </div>
        <div class="sidebar__brand-text">
          <div class="sidebar__brand-name">{config.appName}</div>
          <div class="sidebar__brand-sub">{instansi.nama}</div>
        </div>
      </a>

      <nav class="sidebar__nav" aria-label="Navigasi utama">
        {#each visibleNavGroups as group (group.label)}
          <div class="sidebar__group">
            <div class="sidebar__group-label">{group.label}</div>
            {#each group.items as item (item.path)}
              <a
                class="nav-item"
                class:is-active={isActive(item.path)}
                href={`#${item.path}`}
                title={item.label}
                onclick={() => (mobileOpen = false)}
              >
                <Icon name={item.icon} />
                <span class="nav-item__label">{item.label}</span>
              </a>
            {/each}
          </div>
        {/each}
      </nav>

      <div class="sidebar__foot">
        <strong>Tahun Anggaran {config.tahunAnggaran}</strong>
        SIMBMD v{VERSI} · Permendagri 47/2021
      </div>
    </aside>

    {#if mobileOpen}
      <div class="sidebar-backdrop" role="presentation" onclick={() => (mobileOpen = false)} onkeydown={() => {}}></div>
    {/if}

    <div class="main">
      <header class="topbar">
        <button class="topbar__icon-btn mobile-only" onclick={() => (mobileOpen = true)} aria-label="Buka menu">
          <Icon name="menu" />
        </button>
        <button class="topbar__icon-btn hide-sm" onclick={toggleCollapsed} aria-label="Ciutkan sidebar">
          <Icon name={collapsed ? 'chevronRight' : 'chevronLeft'} />
        </button>

        <form class="topbar__search" onsubmit={submitSearch} role="search">
          <div class="input-group">
            <Icon name="search" />
            <input
              class="input"
              type="search"
              placeholder="Cari aset, kode label, register, atau NIBAR…"
              bind:value={globalQuery}
              aria-label="Pencarian global"
            />
          </div>
        </form>

        <div class="topbar__actions">
          <button class="topbar__icon-btn" onclick={() => theme.toggle()} aria-label="Ganti tema" title="Ganti tema">
            <Icon name={theme.value === 'dark' ? 'sun' : 'moon'} />
          </button>

          <NotificationMenu />

          <span class="topbar__divider"></span>

          <details class="dropdown">
            <summary class="user-menu">
              <span class="avatar">{initials(auth.user?.nama)}</span>
              <span class="user-menu__meta hide-sm">
                <span class="user-menu__name">{auth.user?.nama}</span><br />
                <span class="user-menu__role">{ROLE_LABEL[auth.user?.role ?? 'VIEWER']}</span>
              </span>
              <Icon name="chevronDown" size={14} class="hide-sm" />
            </summary>
            <div class="dropdown__panel dropdown__panel--sm">
              <div class="dropdown__head" style="display:block">
                <div class="strong">{auth.user?.nama}</div>
                <div class="text-xs text-muted">{auth.user?.email}</div>
                <div class="text-xs text-muted" style="margin-top:2px">{auth.user?.skpdNama}</div>
              </div>
              <a class="dropdown__item" href="#/pengaturan"><Icon name="settings" size={15} /> <span>Pengaturan</span></a>
              {#if auth.hasRole('SUPER_ADMIN', 'ADMIN_BMD')}
                <a class="dropdown__item" href="#/pengguna"><Icon name="users" size={15} /> <span>Pengguna &amp; Peran</span></a>
              {/if}
              <button class="dropdown__item" onclick={logout}><Icon name="logout" size={15} /> <span>Keluar</span></button>
            </div>
          </details>
        </div>
      </header>

      <div class="page">
        {#if matched}
          {@const Active = matched.component}
          {#key router.path}<Active {...matched.params} />{/key}
        {:else}
          <NotFound />
        {/if}
      </div>
    </div>
  </div>
{/if}

{#if auth.isAuthenticated}<ImporAsetPanel /><TurPanduan />{/if}
<ToastStack />

{#if kemajuanData < 1}
  <div class="data-siap" role="status">
    <div class="card card__body data-siap__kotak">
      <strong>Menyiapkan data contoh masif</strong>
      <progress value={kemajuanData} max="1" aria-label="Kemajuan pembuatan data"></progress>
      <span class="text-sm text-muted">{Math.round(kemajuanData * 100)}% dari 1.000.000 aset. Data dibuat di peramban ini.</span>
    </div>
  </div>
{/if}

<style>
  .data-siap { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; padding: 16px; background: var(--bg); }
  .data-siap__kotak { display: grid; gap: 10px; width: min(360px, 100%); text-align: center; }
  .data-siap progress { width: 100%; accent-color: var(--brand); }
</style>

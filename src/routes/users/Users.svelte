<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { config } from '$lib/config'
  import type { Skpd, UserCreate, UserRole } from '$lib/types'
  import { ROLE_LABEL } from '$lib/types'
  import { createPager } from '$lib/utils/pager.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { formatNumber, formatRelative, initials } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import ResetPasswordModal from '$lib/components/ResetPasswordModal.svelte'
  import { canResetPassword } from '$lib/user-management-permissions'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import Modal from '$lib/components/Modal.svelte'

  interface UserRow {
    id: string
    nama: string
    nip: string
    username: string
    email: string
    role: UserRole
    skpdNama: string
    aktif: boolean
    terakhirMasuk?: string
  }

  interface UserForm {
    nama: string
    nip: string
    username: string
    email: string
    role: UserRole
    skpdNama: string
    aktif: boolean
  }

  const ROLE_ORDER: UserRole[] = [
    'SUPER_ADMIN',
    'ADMIN_BMD',
    'PENGURUS_BARANG',
    'PENYIMPAN_BARANG',
    'KEPALA_SKPD',
    'AUDITOR',
    'VIEWER',
  ]

  const ROLE_VARIANT: Record<UserRole, string> = {
    SUPER_ADMIN: 'purple',
    ADMIN_BMD: 'brand',
    PENGURUS_BARANG: 'info',
    PENYIMPAN_BARANG: 'info',
    KEPALA_SKPD: 'warning',
    AUDITOR: 'danger',
    VIEWER: 'neutral',
  }

  const columns: Column[] = [
    { key: 'nama', label: 'Pengguna', sortable: true },
    { key: 'nip', label: 'NIP', hideSm: true },
    { key: 'role', label: 'Peran', hideSm: true },
    { key: 'skpdNama', label: 'SKPD', hideSm: true },
    { key: 'terakhirMasuk', label: 'Terakhir Masuk', hideSm: true },
    { key: 'aktif', label: 'Status', hideSm: true },
    { key: 'aksi', label: '', align: 'right', width: '176px' },
  ]

  const emptyForm = (): UserForm => ({
    nama: '',
    nip: '',
    username: '',
    email: '',
    role: 'VIEWER',
    skpdNama: '',
    aktif: true,
  })

  const canManage = $derived(auth.hasRole('SUPER_ADMIN', 'ADMIN_BMD'))
  const assignableRoles = $derived<UserRole[]>(
    auth.user?.role === 'SUPER_ADMIN'
      ? ROLE_ORDER
      : ROLE_ORDER.filter((role) => role !== 'SUPER_ADMIN'),
  )

  const pager = createPager<UserRow>((query) => api.users.list(query), { sort: 'nama,asc' })

  let q = $state('')
  let qDebounced = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined
  let busy = $state<string | null>(null)
  let mode = $state<'create' | 'edit' | null>(null)
  let form = $state<UserForm>(emptyForm())
  let editingUser = $state<UserRow | null>(null)
  let formError = $state('')
  let saving = $state(false)
  let skpdOptions = $state<Skpd[]>([])
  let sandiAkun = $state<{ id: string; nama: string; sandi?: string } | null>(null)

  const isSelf = $derived(editingUser !== null && editingUser.id === auth.user?.id)

  const canEdit = (user: UserRow): boolean =>
    canManage && (auth.user?.role === 'SUPER_ADMIN' || user.role !== 'SUPER_ADMIN')

  $effect(() => {
    if (!canManage) return
    void pager.load({ q: qDebounced })
  })

  onMount(async () => {
    if (!canManage) return
    try {
      skpdOptions = await api.master.skpd()
    } catch {
      /* Saran SKPD bersifat opsional, kolom tetap dapat diisi manual. */
    }
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      if (qDebounced === q) {
        pager.reset()
        void pager.load({ q })
        return
      }
      pager.reset()
      qDebounced = q
    }, 300)
  }

  const resetSearch = () => {
    clearTimeout(searchTimer)
    const alreadyEmpty = q === '' && qDebounced === ''
    q = ''
    qDebounced = ''
    if (alreadyEmpty) {
      pager.reset()
      void pager.load({ q: '' })
    }
  }

  const openCreate = () => {
    if (!canManage) return
    formError = ''
    editingUser = null
    form = emptyForm()
    mode = 'create'
  }

  const openEdit = (user: UserRow) => {
    if (!canEdit(user)) return
    formError = ''
    editingUser = user
    form = {
      nama: user.nama,
      nip: user.nip,
      username: user.username,
      email: user.email,
      role: user.role,
      skpdNama: user.skpdNama,
      aktif: user.aktif,
    }
    mode = 'edit'
  }

  const closeForm = () => {
    if (saving) return
    mode = null
    editingUser = null
    formError = ''
  }

  const toggleActive = async (user: UserRow) => {
    if (!canEdit(user) || user.id === auth.user?.id) return
    busy = user.id
    try {
      await api.users.updateStatus(user.id, !user.aktif)
      toast.success(`Akun ${user.nama} ${user.aktif ? 'dinonaktifkan' : 'diaktifkan'}.`)
      await pager.load({ q: qDebounced })
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal memperbarui status pengguna.')
    } finally {
      busy = null
    }
  }

  const saveUser = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canManage || saving) return
    formError = ''

    const editingSelf = mode === 'edit' && editingUser?.id === auth.user?.id
    const payload: UserCreate = {
      nama: form.nama.trim(),
      nip: form.nip.trim(),
      username: editingSelf ? editingUser?.username ?? form.username.trim() : form.username.trim(),
      email: form.email.trim(),
      role: form.role,
      skpdNama: form.skpdNama.trim(),
      aktif: form.aktif,
    }

    if (!payload.nama) {
      formError = 'Nama lengkap wajib diisi.'
      return
    }
    if (!payload.username) {
      formError = 'Username wajib diisi.'
      return
    }
    if (payload.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
      formError = 'Format email tidak valid.'
      return
    }

    saving = true
    try {
      if (mode === 'create') {
        const dibuat = await api.users.create(payload)
        toast.success(`Pengguna ${payload.nama} berhasil ditambahkan.`)
        if (dibuat.passwordSementara) sandiAkun = { id: dibuat.id, nama: payload.nama, sandi: dibuat.passwordSementara }
      } else if (mode === 'edit' && editingUser) {
        await api.users.update(editingUser.id, payload)
        if (editingUser.id === auth.user?.id) {
          auth.updateProfile({
            nama: payload.nama,
            nip: payload.nip,
            email: payload.email,
            skpdNama: payload.skpdNama,
          })
        }
        toast.success(`Perubahan data ${payload.nama} berhasil disimpan.`)
      }
      mode = null
      editingUser = null
      pager.reset()
      await pager.load({ q: qDebounced })
    } catch (err) {
      formError = (err as { messageForUser?: string }).messageForUser ?? 'Gagal menyimpan pengguna.'
    } finally {
      saving = false
    }
  }

  const deleteUser = async (user: UserRow) => {
    if (!canEdit(user)) return
    if (user.id === auth.user?.id) {
      toast.error('Akun yang sedang dipakai tidak dapat dihapus.')
      return
    }
    if (!confirm(`Hapus pengguna ${user.nama}? Tindakan ini tidak dapat dibatalkan.`)) return
    busy = user.id
    try {
      await api.users.remove(user.id)
      toast.success(`Pengguna ${user.nama} berhasil dihapus.`)
      await pager.load({ q: qDebounced })
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal menghapus pengguna.')
    } finally {
      busy = null
    }
  }
</script>

{#if sandiAkun}
  <ResetPasswordModal {...sandiAkun} onclose={() => (sandiAkun = null)} />
{/if}

<PageHeader
  title="Pengguna & Peran"
  subtitle="Manajemen akses pengguna berdasarkan tugas dan kewenangan pengelolaan BMD"
  icon="users"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pengguna & Peran' }]}
>
  {#if canManage}
    <button class="btn btn--sm" onclick={() => pager.load({ q: qDebounced })} disabled={pager.loading}>
      <Icon name="refresh" size={15} /> Muat ulang
    </button>
    <button class="btn btn--primary btn--sm" onclick={openCreate}>
      <Icon name="plus" size={15} /> Tambah pengguna
    </button>
  {/if}
</PageHeader>

{#if !canManage}
  <div class="denied">
    <div class="card denied__card">
      <div class="denied__icon"><Icon name="lock" size={22} /></div>
      <h2 class="denied__title">Akses ditolak</h2>
      <p class="denied__text">
        Halaman Pengguna &amp; Peran hanya dapat dibuka oleh Super Admin dan Admin BMD. Akun Anda
        saat ini memakai peran {ROLE_LABEL[auth.user?.role ?? 'VIEWER']}.
      </p>
      <a class="btn btn--primary" href="#/">Kembali ke beranda</a>
    </div>
  </div>
{:else}
  <div class="permendagri-note mb-16">
    <Icon name="shield" size={16} />
    <span>
      Pemisahan peran mengikuti fungsi pengelolaan BMD: Pengelola Barang (BPKAD), Pengguna Barang
      (Kepala SKPD), Pengurus Barang, dan Penyimpan Barang.
    </span>
  </div>

  <div class="card">
    <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
      <div class="row gap-8 row--wrap user-toolbar">
        <div class="input-group grow user-toolbar__search">
          <Icon name="search" />
          <input
            class="input"
            placeholder="Cari nama, NIP, atau username..."
            aria-label="Cari pengguna"
            bind:value={q}
            oninput={onSearch}
          />
        </div>
        <button class="btn btn--ghost btn--sm" onclick={resetSearch}>
          <Icon name="refresh" size={14} /> Reset
        </button>
        <span class="grow"></span>
        <span class="badge badge--neutral badge--sm">{formatNumber(pager.total)} pengguna</span>
      </div>
    </div>

    {#if pager.error}
      <div class="note note--danger" style="margin:14px 16px" role="alert">
        <Icon name="alert" /><div class="grow">{pager.error}</div>
        <button class="btn btn--sm" onclick={() => pager.load({ q: qDebounced })}>Coba lagi</button>
      </div>
    {/if}

    <div class="user-table">
      <DataTable
        columns={columns}
        rows={pager.items}
        loading={pager.loading}
        rowKey={(user) => user.id}
        sort={pager.sort}
        onsort={(key) => pager.toggleSort(key)}
        emptyTitle="Tidak ada pengguna"
        emptyDescription="Belum ada pengguna yang cocok. Ubah kata kunci pencarian atau tambahkan pengguna baru."
      >
        {#snippet row(user: UserRow)}
          <tr>
            <td>
              <div class="row gap-8">
                <span class="avatar avatar--sm">{initials(user.nama)}</span>
                <div style="min-width:0">
                  <div class="primary truncate user-cell-name">{user.nama}</div>
                  <div class="text-xs text-muted truncate user-cell-name">{user.email || 'Tanpa email'}</div>
                  <div class="user-cell-meta">
                    <span class="badge badge--{ROLE_VARIANT[user.role]} badge--sm">{ROLE_LABEL[user.role]}</span>
                    <span class="badge badge--{user.aktif ? 'success' : 'neutral'} badge--dot badge--sm">
                      {user.aktif ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                </div>
              </div>
            </td>
            <td class="mono text-sm hide-sm">{user.nip || '-'}</td>
            <td class="hide-sm">
              <span class="badge badge--{ROLE_VARIANT[user.role]} badge--sm">{ROLE_LABEL[user.role]}</span>
            </td>
            <td class="hide-sm"><div class="truncate" style="max-width:170px">{user.skpdNama || '-'}</div></td>
            <td class="text-sm nowrap hide-sm">{user.terakhirMasuk ? formatRelative(user.terakhirMasuk) : 'Belum pernah'}</td>
            <td class="hide-sm">
              <span class="badge badge--{user.aktif ? 'success' : 'neutral'} badge--dot badge--sm">
                {user.aktif ? 'Aktif' : 'Nonaktif'}
              </span>
            </td>
            <td>
              <div class="cell-actions">
                {#if canEdit(user)}
                  <button
                    class="btn btn--ghost btn--sm btn--icon"
                    aria-label={`Ubah data ${user.nama}`}
                    title="Ubah data"
                    onclick={() => openEdit(user)}
                  >
                    <Icon name="edit" size={15} />
                  </button>
                  <button
                    class="btn btn--ghost btn--sm btn--icon"
                    aria-label={user.aktif ? `Nonaktifkan ${user.nama}` : `Aktifkan ${user.nama}`}
                    title={user.id === auth.user?.id
                      ? 'Tidak dapat menonaktifkan akun sendiri'
                      : user.aktif ? 'Nonaktifkan akun' : 'Aktifkan akun'}
                    onclick={() => toggleActive(user)}
                    disabled={busy === user.id || user.id === auth.user?.id}
                  >
                    <Icon name={user.aktif ? 'xCircle' : 'checkCircle'} size={15} />
                  </button>
                  {#if canResetPassword(auth.user?.role, user.role, user.id === auth.user?.id)}
                    <button
                      class="btn btn--ghost btn--sm btn--icon"
                      aria-label={`Reset password ${user.nama}`}
                      title="Reset password"
                      onclick={() => (sandiAkun = { id: user.id, nama: user.nama })}
                    >
                      <Icon name="lock" size={15} />
                    </button>
                  {/if}
                  {#if user.id !== auth.user?.id}
                    <button
                      class="btn btn--ghost btn--sm btn--icon"
                      aria-label={`Hapus ${user.nama}`}
                      title="Hapus pengguna"
                      onclick={() => deleteUser(user)}
                      disabled={busy === user.id}
                    >
                      <Icon name="trash" size={15} />
                    </button>
                  {/if}
                {:else}
                  <span class="text-xs text-muted">Hanya Super Admin</span>
                {/if}
              </div>
            </td>
          </tr>
        {/snippet}
      </DataTable>
    </div>

    <Pagination
      page={pager.page}
      size={pager.size}
      total={pager.total}
      onchange={(p) => pager.setPage(p)}
      onsize={(s) => pager.setSize(s)}
    />
  </div>

  <Modal
    open={mode !== null}
    title={mode === 'create' ? 'Tambah Pengguna' : 'Edit Pengguna'}
    subtitle={mode === 'create'
      ? 'Buat akun baru dan tentukan peran aksesnya.'
      : 'Perbarui data akun dan peran akses pengguna.'}
    onclose={closeForm}
  >
    <form id="user-form" class="user-form" onsubmit={saveUser}>
      <div class="field">
        <label class="field__label" for="user-nama">Nama lengkap <span class="req">*</span></label>
        <input
          id="user-nama"
          class="input"
          bind:value={form.nama}
          required
          maxlength="120"
          autocomplete="name"
          placeholder="Nama lengkap pengguna"
        />
      </div>
      <div class="field">
        <label class="field__label" for="user-nip">NIP</label>
        <input
          id="user-nip"
          class="input mono"
          bind:value={form.nip}
          maxlength="18"
          inputmode="numeric"
          autocomplete="off"
          placeholder="18 digit NIP"
        />
      </div>
      <div class="field">
        <label class="field__label" for="user-username">Username <span class="req">*</span></label>
        <input
          id="user-username"
          class="input"
          bind:value={form.username}
          required
          maxlength="40"
          autocomplete="username"
          placeholder="Username untuk masuk"
          disabled={isSelf}
        />
        {#if isSelf}
          <span class="field__hint">Username akun yang sedang dipakai tidak dapat diubah.</span>
        {/if}
      </div>
      <div class="field">
        <label class="field__label" for="user-email">Email dinas</label>
        <input
          id="user-email"
          class="input"
          type="email"
          bind:value={form.email}
          maxlength="120"
          autocomplete="email"
          placeholder="nama@skpd.go.id"
        />
      </div>
      <div class="field">
        <label class="field__label" for="user-role">Peran <span class="req">*</span></label>
        <select id="user-role" class="select" bind:value={form.role} disabled={isSelf}>
          {#each assignableRoles as role (role)}
            <option value={role}>{ROLE_LABEL[role]}</option>
          {/each}
        </select>
        {#if isSelf}
          <span class="field__hint">Peran akun yang sedang dipakai tidak dapat diubah dari halaman ini.</span>
        {/if}
      </div>
      <div class="field">
        <label class="field__label" for="user-skpd">SKPD</label>
        <input
          id="user-skpd"
          class="input"
          list="user-skpd-options"
          bind:value={form.skpdNama}
          maxlength="160"
          autocomplete="organization"
          placeholder="Nama SKPD"
        />
        <datalist id="user-skpd-options">
          {#each skpdOptions as item (item.id)}
            <option value={item.nama}></option>
          {/each}
        </datalist>
      </div>
      <div class="field">
        <span class="field__label">Status akun</span>
        <label class="checkbox">
          <input type="checkbox" bind:checked={form.aktif} disabled={isSelf} />
          <span>Aktif dan dapat masuk</span>
        </label>
        {#if isSelf}
          <span class="field__hint">Akun yang sedang dipakai tidak dapat dinonaktifkan.</span>
        {/if}
      </div>
      {#if mode === 'create' && config.useMock}
        <div class="note user-form__full">
          <Icon name="info" />
          <span>Mode demo: akun baru memakai kata sandi awal <strong>pengguna123</strong>.</span>
        </div>
      {/if}
      {#if formError}
        <div class="note note--danger user-form__full" role="alert">
          <Icon name="alert" /><span>{formError}</span>
        </div>
      {/if}
    </form>
    {#snippet footer()}
      <button class="btn user-form__action" type="button" onclick={closeForm} disabled={saving}>Batal</button>
      <button class="btn btn--primary user-form__action" type="submit" form="user-form" disabled={saving}>
        {saving ? 'Menyimpan...' : mode === 'create' ? 'Tambah pengguna' : 'Simpan perubahan'}
      </button>
    {/snippet}
  </Modal>
{/if}

<style>
  .user-toolbar__search { max-width: 340px; }
  .user-cell-name { max-width: 170px; }
  .user-cell-meta { display: none; flex-wrap: wrap; gap: 4px; margin-top: 4px; }

  .denied { display: flex; justify-content: center; padding: 48px 16px; }
  .denied__card { max-width: 460px; text-align: center; padding: 32px 28px; }
  .denied__icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    height: 48px;
    margin-bottom: 12px;
    border-radius: 12px;
    background: var(--danger-soft);
    color: var(--danger);
  }
  .denied__title { margin: 0 0 8px; font-size: 18px; }
  .denied__text { margin: 0 0 20px; color: var(--muted); font-size: 13.5px; line-height: 1.6; }

  .user-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .user-form :global(.input), .user-form :global(.select) { min-height: 44px; height: 44px; }
  .user-form__full { grid-column: 1 / -1; }
  .user-form__action { min-height: 44px; }

  @media (max-width: 640px) {
    .user-toolbar { align-items: stretch; }
    .user-toolbar__search { max-width: none; flex: 1 1 100%; }
    .user-cell-name { max-width: 130px; }
    .user-cell-meta { display: flex; }
    .user-table :global(.table th),
    .user-table :global(.table td) { padding-left: 10px; padding-right: 10px; }
  }

  @media (max-width: 560px) {
    .user-form { grid-template-columns: 1fr; }
    .user-form__full { grid-column: auto; }
  }
</style>

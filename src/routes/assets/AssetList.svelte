<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { onMount, untrack } from 'svelte'
  import { api } from '$lib/api'
  import { router } from '$lib/router.svelte'
  import { createPager } from '$lib/utils/pager.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import type { Asset, Skpd } from '$lib/types'
  import { POS_NON_KIB_LABEL } from '$lib/reklasifikasi'
  import { KIB_REF, KONDISI_LABEL, STATUS_LABEL, KOMPTABILITAS_LABEL } from '$lib/types'
  import { formatRupiah, formatRupiahCompact, formatNumber, downloadCsv } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import KibBadge from '$lib/components/KibBadge.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import ImporAsetModal from '$lib/components/ImporAsetModal.svelte'
  import { bolehImporAset } from '$lib/impor-aset'
  import { imporAset } from '$lib/stores/impor-aset.svelte'
  import { auth } from '$lib/stores/auth.svelte'

  const GAMBAR_DEFAULT = `${import.meta.env.BASE_URL}aset-default.svg`

  const pager = createPager<Asset>((query) => api.assets.list(query), { sort: 'updatedAt,desc' })

  let searchInput = $state(router.query.q ?? '')
  let skpdList = $state<Skpd[]>([])
  let selected = $state<Set<string>>(new Set())
  let confirmDelete = $state<Asset[] | null>(null)
  let busy = $state(false)
  let exporting = $state(false)
  let imporOpen = $state(false)
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const q = $derived(router.query.q ?? '')
  const kib = $derived(router.query.kib ?? '')
  const skpdId = $derived(router.query.skpdId ?? '')
  const kondisi = $derived(router.query.kondisi ?? '')
  const status = $derived(router.query.status ?? '')
  const komptabilitas = $derived(router.query.komptabilitas ?? '')

  const filters = $derived({ q, kib, skpdId, kondisi, status, komptabilitas })

  const columns: Column[] = [
    { key: 'nama', label: 'Aset', sortable: true },
    { key: 'kib', label: 'KIB', width: '62px' },
    { key: 'skpdNama', label: 'SKPD / Lokasi', sortable: true },
    { key: 'nilaiPerolehan', label: 'Nilai Perolehan', align: 'right', sortable: true },
    { key: 'kondisi', label: 'Kondisi / Status' },
    { key: 'aksi', label: '', align: 'right', width: '84px' },
  ]

  $effect(() => {
    void imporAset.versi // muat ulang saat impor di latar menambah aset
    void pager.load({ ...filters })
  })

  // "Lihat data aset" pada panel impor: kembali ke halaman pertama, terbaru di atas.
  $effect(() => {
    if (imporAset.lihat) untrack(() => pager.setSort('updatedAt,desc'))
  })

  $effect(() => {
    searchInput = router.query.q ?? ''
  })

  onMount(async () => {
    try {
      skpdList = await api.master.skpd()
    } catch {
      skpdList = []
    }
  })

  const setFilter = (key: string, value: string) => {
    pager.reset()
    router.setQuery({ [key]: value || undefined })
  }

  const onSearchInput = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      pager.reset()
      router.setQuery({ q: searchInput.trim() || undefined })
    }, 350)
  }

  const resetFilters = () => {
    searchInput = ''
    pager.reset()
    router.navigate('/aset', { replace: true })
  }

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    selected = next
  }

  const allSelected = $derived(
    pager.items.length > 0 && pager.items.every((item) => selected.has(item.id)),
  )

  const toggleAll = () => {
    selected = allSelected ? new Set() : new Set(pager.items.map((item) => item.id))
  }

  const exportCsv = async () => {
    exporting = true
    try {
      const result = await api.assets.list({ ...filters, page: 0, size: 1000, sort: pager.sort })
      const stamp = new Date().toISOString().slice(0, 10)
      downloadCsv(
        `data-aset-bmd-${stamp}.csv`,
        ['Kode Label', 'Kode Register', 'NIBAR', 'Nama Aset', 'KIB', 'Jenis', 'SKPD', 'Lokasi', 'Tanggal Perolehan', 'Tanggal Dokumen (BAST)', 'Nilai Perolehan', 'Nilai Buku', 'Komptabilitas', 'Kondisi', 'Status'],
        result.content.map((a) => [
          a.kodeLabel, a.kodeRegister, a.nibar, a.nama, a.posReklasifikasi ? POS_NON_KIB_LABEL[a.posReklasifikasi === 'BERSEJARAH' ? 'SEJARAH' : 'LAIN'] : `KIB ${a.kib}`, a.jenis, a.skpdNama, a.lokasiNama,
          a.tanggalPerolehan.slice(0, 10), a.tanggalDokumen?.slice(0, 10) ?? '', a.nilaiPerolehan, a.nilaiBuku,
          a.komptabilitas ? KOMPTABILITAS_LABEL[a.komptabilitas] : '',
          KONDISI_LABEL[a.kondisi], STATUS_LABEL[a.status],
        ]),
      )
      const total = result.page.totalElements
      if (total > result.content.length) {
        toast.error(`Hanya ${formatNumber(result.content.length)} dari ${formatNumber(total)} aset yang diekspor. Persempit filter untuk mengekspor sisanya.`)
      } else {
        toast.success(`${formatNumber(result.content.length)} baris diekspor ke CSV.`)
      }
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal mengekspor data.')
    } finally {
      exporting = false
    }
  }

  const doDelete = async () => {
    if (!confirmDelete?.length) return
    busy = true
    try {
      await Promise.all(confirmDelete.map((item) => api.assets.remove(item.id)))
      toast.success(
        confirmDelete.length === 1
          ? `Aset "${confirmDelete[0].nama}" berhasil dihapus.`
          : `${confirmDelete.length} aset berhasil dihapus.`,
      )
      selected = new Set()
      confirmDelete = null
      await pager.load({ ...filters })
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal menghapus aset.')
    } finally {
      busy = false
    }
  }

  const activeFilterCount = $derived(
    [q, kib, skpdId, kondisi, status, komptabilitas].filter(Boolean).length,
  )
</script>

<PageHeader
  title="Data Aset"
  subtitle="Daftar Barang Milik Daerah beserta klasifikasi, nilai, dan kondisinya"
  icon="box"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Data Aset' }]}
>
  <button class="btn btn--sm" onclick={exportCsv} disabled={exporting}>
    <Icon name="download" size={15} /> {exporting ? 'Mengekspor…' : 'Ekspor CSV'}
  </button>
  {#if bolehImporAset(auth.user?.role)}
    <button class="btn btn--sm" onclick={() => (imporOpen = true)}>
      <Icon name="upload" size={15} /> Impor
    </button>
  {/if}
  <a class="btn btn--primary btn--sm" href="#/aset/baru">
    <Icon name="plus" size={15} /> Tambah Aset
  </a>
</PageHeader>

{#if imporOpen}<ImporAsetModal onclose={() => (imporOpen = false)} />{/if}

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="filter-grid">
      <div class="field">
        <label class="field__label" for="cari-aset">Pencarian</label>
        <div class="input-group">
          <Icon name="search" />
          <input
            id="cari-aset"
            class="input"
            placeholder="Nama, kode label, register, atau NIBAR…"
            bind:value={searchInput}
            oninput={onSearchInput}
          />
        </div>
      </div>

      <div class="field">
        <label class="field__label" for="filter-kib">Golongan KIB</label>
        <select id="filter-kib" class="select" value={kib} onchange={(e) => setFilter('kib', e.currentTarget.value)}>
          <option value="">Semua golongan dan pos</option>
          {#each Object.entries(KIB_REF) as [code, ref] (code)}
            <option value={code}>{code}: {ref.nama}</option>
          {/each}
          <option value="LAIN">Aset Lainnya</option>
          <option value="SEJARAH">Aset Bersejarah</option>
        </select>
      </div>

      <div class="field">
        <label class="field__label" for="filter-skpd">SKPD</label>
        <select id="filter-skpd" class="select" value={skpdId} onchange={(e) => setFilter('skpdId', e.currentTarget.value)}>
          <option value="">Semua SKPD</option>
          {#each skpdList as skpd (skpd.id)}
            <option value={skpd.id}>{skpd.kode} · {skpd.nama}</option>
          {/each}
        </select>
      </div>

      <div class="field">
        <label class="field__label" for="filter-kondisi">Kondisi</label>
        <select id="filter-kondisi" class="select" value={kondisi} onchange={(e) => setFilter('kondisi', e.currentTarget.value)}>
          <option value="">Semua kondisi</option>
          {#each Object.entries(KONDISI_LABEL) as [value, label] (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      </div>

      <div class="field">
        <label class="field__label" for="filter-status">Status</label>
        <select id="filter-status" class="select" value={status} onchange={(e) => setFilter('status', e.currentTarget.value)}>
          <option value="">Semua status</option>
          {#each Object.entries(STATUS_LABEL) as [value, label] (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      </div>

      <div class="field">
        <label class="field__label" for="filter-komptabilitas">Komptabilitas</label>
        <select id="filter-komptabilitas" class="select" value={komptabilitas} onchange={(e) => setFilter('komptabilitas', e.currentTarget.value)}>
          <option value="">Semua</option>
          {#each Object.entries(KOMPTABILITAS_LABEL) as [value, label] (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      </div>

      <button class="btn btn--ghost" onclick={resetFilters} disabled={activeFilterCount === 0}>
        <Icon name="refresh" size={15} /> Reset
      </button>
    </div>
  </div>

  <div class="table-toolbar">
    <div class="row gap-8 text-sm text-muted">
      <label class="checkbox">
        <input type="checkbox" checked={allSelected} onchange={toggleAll} disabled={pager.items.length === 0} />
        Pilih halaman ini
      </label>
      {#if activeFilterCount > 0}
        <span class="badge badge--brand badge--sm">{activeFilterCount} filter aktif</span>
      {/if}
    </div>
    <div class="row gap-8">
      <span class="text-sm text-muted">{formatNumber(pager.total)} aset ditemukan</span>
    </div>
  </div>

  {#if selected.size > 0}
    <div class="selected-bar">
      <Icon name="checkCircle" size={15} />
      <span>{selected.size} aset dipilih</span>
      <span class="grow"></span>
      <button
        class="btn btn--sm btn--danger-soft"
        onclick={() => (confirmDelete = pager.items.filter((a) => selected.has(a.id)))}
      >
        <Icon name="trash" size={14} /> Hapus terpilih
      </button>
      <button class="btn btn--ghost btn--sm" onclick={() => (selected = new Set())}>Batal</button>
    </div>
  {/if}

  {#if pager.error}
    <div class="note note--danger" style="margin:14px 16px">
      <Icon name="alert" />
      <div class="grow">{pager.error}</div>
      <button class="btn btn--sm" onclick={() => pager.load({ ...filters })}>Coba lagi</button>
    </div>
  {/if}

  <DataTable
    columns={columns}
    rows={pager.items}
    loading={pager.loading}
    rowKey={(a) => a.id}
    sort={pager.sort}
    onsort={(key) => pager.toggleSort(key)}
    emptyTitle="Tidak ada aset yang cocok"
    emptyDescription="Ubah kata kunci atau reset filter untuk melihat seluruh data aset."
  >
    {#snippet row(a: Asset)}
      <tr class="clickable" class:is-selected={selected.has(a.id)} onclick={() => router.navigate(`/aset/${a.id}`)}>
        <td>
          <div class="row gap-8">
            <label class="checkbox" onclickcapture={(e) => e.stopPropagation()}><input
              type="checkbox"
              checked={selected.has(a.id)}
              onclick={(e) => e.stopPropagation()}
              onchange={() => toggle(a.id)}
              aria-label="Pilih {a.nama}"
            /></label>
            <img
              class="aset-thumb"
              src={a.fotoUrl || GAMBAR_DEFAULT}
              alt={a.fotoUrl ? `Foto ${a.nama}` : ''}
              width="44"
              height="44"
              loading="lazy"
              onerror={(e) => {
                const img = e.currentTarget as HTMLImageElement
                if (!img.src.endsWith(GAMBAR_DEFAULT)) img.src = GAMBAR_DEFAULT
              }}
            />
            <div style="min-width:0">
              <div class="primary truncate" style="max-width:185px">{a.nama}</div>
              <div class="text-xs text-muted mono" title={a.kodeRegister}>{registerRingkas(a.kodeRegister)}</div>
            </div>
          </div>
        </td>
        <td>
          <KibBadge kib={a.kib} />
          {#if a.posReklasifikasi}
            <div class="text-xs text-muted">{a.posReklasifikasi === 'BERSEJARAH' ? 'Bersejarah' : 'Aset Lainnya'}</div>
          {/if}
        </td>
        <td>
          <div class="truncate" style="max-width:210px">{a.skpdNama}</div>
          <div class="text-xs text-muted truncate" style="max-width:210px">{a.lokasiNama}{a.ruangan ? `, ${a.ruangan}` : ''}</div>
        </td>
        <td class="text-right nowrap">
          <div class="primary">{formatRupiah(a.nilaiPerolehan)}</div>
          <div class="text-xs text-muted">Buku {formatRupiahCompact(a.nilaiBuku)}</div>
          {#if a.komptabilitas}
            <span
              class="badge badge--sm mt-8"
              class:badge--brand={a.komptabilitas === 'INTRAKOMPTABEL'}
              class:badge--purple={a.komptabilitas === 'EKSTRAKOMPTABEL'}
            >
              {KOMPTABILITAS_LABEL[a.komptabilitas]}
            </span>
          {/if}
        </td>
        <td>
          <div class="aset-status"><StatusBadge status={a.kondisi} size="sm" /><StatusBadge status={a.status} size="sm" /></div>
        </td>
        <td>
          <div class="cell-actions">
            <a
              class="btn btn--ghost btn--icon btn--sm"
              href={`#/aset/${a.id}`}
              onclick={(e) => e.stopPropagation()}
              title="Lihat detail"
            >
              <Icon name="eye" size={15} />
            </a>
            <a
              class="btn btn--ghost btn--icon btn--sm"
              href={`#/aset/${a.id}/ubah`}
              onclick={(e) => e.stopPropagation()}
              title="Ubah aset"
            >
              <Icon name="edit" size={15} />
            </a>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination
    page={pager.page}
    size={pager.size}
    total={pager.total}
    onchange={(page) => pager.setPage(page)}
    onsize={(size) => pager.setSize(size)}
  />
</div>

<Modal
  open={confirmDelete !== null}
  title="Hapus aset?"
  subtitle="Tindakan ini tidak dapat dibatalkan dan akan tercatat pada jejak audit."
  onclose={() => (confirmDelete = null)}
>
  <div class="note note--danger">
    <Icon name="alert" />
    <div>
      {#if confirmDelete?.length === 1}
        Aset <strong>{confirmDelete[0].nama}</strong> ({confirmDelete[0].kodeRegister}) akan dihapus dari daftar BMD.
      {:else}
        <strong>{confirmDelete?.length ?? 0} aset</strong> akan dihapus dari daftar BMD.
      {/if}
    </div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => (confirmDelete = null)} disabled={busy}>Batal</button>
    <button class="btn btn--danger" onclick={doDelete} disabled={busy}>
      <Icon name="trash" size={15} /> {busy ? 'Menghapus…' : 'Ya, hapus'}
    </button>
  {/snippet}
</Modal>

<style>
  .aset-status {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
  .aset-thumb {
    flex: none;
    width: 44px;
    height: 44px;
    object-fit: cover;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface-2);
  }
</style>

<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { config } from '$lib/config'
  import type { RkbmdItem, Skpd, Asset } from '$lib/types'
  import { formatRupiah, formatRupiahCompact, formatDate, formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import KibBadge from '$lib/components/KibBadge.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import CurrencyInput from '$lib/components/CurrencyInput.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'

  const pager = createPager<RkbmdItem>((query) => api.planning.list(query), { sort: 'diajukanPada,desc' })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state('')
  let skpdList = $state<Skpd[]>([])
  let assetList = $state<Asset[]>([])
  let showForm = $state(false)
  let saving = $state(false)
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  let form = $state({
    namaBarang: '',
    skpdNama: '',
    jenis: 'BARU',
    asetId: '',
    jumlah: 1,
    satuan: 'Unit',
    estimasiBiaya: 0,
    prioritas: 'SEDANG',
  })

  const JENIS_REQUIRE_ASSET: RkbmdItem['jenis'][] = ['PEMELIHARAAN', 'PEMANFAATAN']

  let assetSearch = $state('')
  let assetComboOpen = $state(false)
  let assetHighlight = $state(-1)

  const selectAsset = (a: Asset) => {
    form.asetId = a.id
    assetComboOpen = false
    assetSearch = ''
    assetHighlight = -1
  }

  const filteredAssets = $derived(
    assetList.filter((a) =>
      !assetSearch ||
      `${a.nama} ${a.kodeRegister}`.toLowerCase().includes(assetSearch.toLowerCase()),
    ),
  )

  const columns: Column[] = [
    { key: 'nomor', label: 'Nomor / Usulan', sortable: true },
    { key: 'skpdNama', label: 'SKPD' },
    { key: 'jenis', label: 'Jenis' },
    { key: 'jumlah', label: 'Jumlah', align: 'right' },
    { key: 'estimasiBiaya', label: 'Estimasi Biaya', align: 'right', sortable: true },
    { key: 'prioritas', label: 'Prioritas' },
    { key: 'status', label: 'Status' },
    { key: 'aksi', label: '', align: 'right', width: '96px' },
  ]

  const STATUSES = [
    ['DRAFT', 'Draft'], ['DIAJUKAN', 'Diajukan'], ['DIVERIFIKASI', 'Diverifikasi'],
    ['DISETUJUI', 'Disetujui'], ['DITOLAK', 'Ditolak'], ['SELESAI', 'Selesai'],
  ]

  $effect(() => {
    void pager.load({ q: qDebounced, status })
  })

  onMount(async () => {
    try {
      const [skpds, assets] = await Promise.all([api.master.skpd(), api.assets.list({ size: 500 })])
      skpdList = skpds
      assetList = assets.content ?? assets
    } catch {
      skpdList = []
      assetList = []
    }
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const reload = () => pager.load({ q: qDebounced, status })

  const create = async () => {
    if (!form.namaBarang.trim() || !form.skpdNama) {
      toast.warning('Nama barang dan SKPD wajib diisi.')
      return
    }
    if (JENIS_REQUIRE_ASSET.includes(form.jenis as RkbmdItem['jenis']) && !form.asetId) {
      toast.warning('Aset wajib dipilih untuk usulan jenis ini.')
      return
    }
    saving = true
    try {
      const selectedAsset = assetList.find((a) => a.id === form.asetId)
      await api.planning.create({
        nomor: `RKBMD/${form.skpdNama.slice(0, 6).toUpperCase()}/${Date.now().toString().slice(-4)}/${config.tahunAnggaran}`,
        tahunAnggaran: config.tahunAnggaran,
        skpdNama: form.skpdNama,
        namaBarang: form.namaBarang,
        kib: selectedAsset?.kib ?? 'B',
        jenis: form.jenis as RkbmdItem['jenis'],
        jumlah: Number(form.jumlah),
        satuan: form.satuan,
        estimasiBiaya: Number(form.estimasiBiaya),
        sumberDana: 'APBD',
        prioritas: form.prioritas as RkbmdItem['prioritas'],
        status: 'DIAJUKAN',
        diajukanOleh: auth.user?.nama ?? 'Pengurus Barang',
        diajukanPada: new Date().toISOString(),
        asetId: form.asetId || undefined,
        asetKodeRegister: selectedAsset?.kodeRegister ?? undefined,
        asetNama: selectedAsset?.nama ?? undefined,
      })
      toast.success('Usulan RKBMD berhasil diajukan.')
      showForm = false
      form = { namaBarang: '', skpdNama: '', jenis: 'BARU', asetId: '', jumlah: 1, satuan: 'Unit', estimasiBiaya: 0, prioritas: 'SEDANG' }
      assetSearch = ''
      await reload()
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal membuat usulan.')
    } finally {
      saving = false
    }
  }
</script>

<PageHeader
  title="Perencanaan Kebutuhan BMD"
  subtitle={`Rencana Kebutuhan Barang Milik Daerah (RKBMD) Tahun Anggaran ${config.tahunAnggaran}`}
  icon="clipboard"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Perencanaan' }]}
>
  <span class="badge badge--brand">{formatNumber(pager.total)} usulan</span>
  <button class="btn btn--primary btn--sm" onclick={() => (showForm = true)}>
    <Icon name="plus" size={15} /> Tambah Usulan
  </button>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>
    RKBMD disusun oleh Pengguna Barang berdasarkan rencana strategis dan kebutuhan penyelenggaraan
    tugas pemerintahan, lalu diverifikasi oleh Pengelola Barang (BPKAD), sesuai Permendagri 47/2021 Bab III.
  </span>
</div>

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:340px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor usulan atau nama barang…" aria-label="Cari nomor usulan atau nama barang" bind:value={q} oninput={onSearch} />
      </div>
      <select aria-label="Saring status" class="select" style="width:190px" value={status} onchange={(e) => (status = e.currentTarget.value)}>
        <option value="">Semua status</option>
        {#each STATUSES as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
      <button class="btn btn--ghost btn--sm" disabled={!q && !status} onclick={() => { q = ''; qDebounced = ''; status = '' }}>
        <Icon name="refresh" size={14} /> Reset
      </button>
      <span class="grow"></span>
      <span class="text-sm text-muted">Total estimasi:
        <strong>{formatRupiahCompact(pager.items.reduce((sum, item) => sum + item.estimasiBiaya, 0))}</strong> (halaman ini)
      </span>
    </div>
  </div>

  {#if pager.error}
    <div class="note note--danger" style="margin:14px 16px">
      <Icon name="alert" /><div class="grow">{pager.error}</div>
      <button class="btn btn--sm" onclick={reload}>Coba lagi</button>
    </div>
  {/if}

  <DataTable
    columns={columns}
    rows={pager.items}
    loading={pager.loading}
    rowKey={(item) => item.id}
    sort={pager.sort}
    onsort={(key) => pager.toggleSort(key)}
    emptyTitle="Belum ada usulan RKBMD"
    emptyDescription="Usulan kebutuhan barang akan tampil di sini setelah diajukan oleh SKPD."
  >
    {#snippet row(item: RkbmdItem)}
      <tr>
        <td>
          <div class="primary mono">{item.nomor}</div>
          <div class="text-xs text-muted">{item.namaBarang}</div>
        </td>
        <td><div class="truncate" style="max-width:190px">{item.skpdNama}</div></td>
        <td>
          <div class="row gap-8">
            <KibBadge kib={item.kib} />
            <span class="text-xs">{item.jenis}</span>
          </div>
        </td>
        <td class="text-right nowrap">{formatNumber(item.jumlah)} {item.satuan}</td>
        <td class="text-right nowrap primary">{formatRupiah(item.estimasiBiaya)}</td>
        <td><StatusBadge status={item.prioritas} size="sm" dot={false} /></td>
        <td><StatusBadge status={item.status} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module="RKBMD"
              id={item.id}
              nomor={item.nomor}
              status={item.status}
              skpdNama={item.skpdNama}
              onupdated={reload}
            />
            <a class="btn btn--ghost btn--icon btn--sm" href={`#/alur-kerja/RKBMD/${item.id}`} title="Buka detail alur kerja">
              <Icon name="eye" size={15} />
            </a>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

<Modal
  open={showForm}
  title="Tambah Usulan RKBMD"
  subtitle="Usulan akan berstatus Diajukan dan menunggu verifikasi BPKAD."
  onclose={() => (showForm = false)}
>
  <div class="form-grid">
    <div class="field span-2">
      <label class="field__label" for="rkbm-nama">Nama Barang / Kebutuhan</label>
      <input id="rkbm-nama" class="input" bind:value={form.namaBarang} placeholder="mis. Laptop untuk bidang pelayanan" />
    </div>
    <div class="field span-2">
      <label class="field__label" for="rkbm-skpd">SKPD</label>
      <select id="rkbm-skpd" class="select" bind:value={form.skpdNama}>
        <option value="">Pilih SKPD…</option>
        {#each skpdList as skpd (skpd.id)}
          <option value={skpd.nama}>{skpd.nama}</option>
        {/each}
      </select>
    </div>
    <div class="field">
      <label class="field__label" for="rkbm-jenis">Jenis Kebutuhan</label>
      <select id="rkbm-jenis" class="select" bind:value={form.jenis}>
        <option value="BARU">Barang Baru</option>
        <option value="PENGGANTIAN">Penggantian</option>
        <option value="PEMELIHARAAN">Pemeliharaan</option>
        <option value="PEMANFAATAN">Pemanfaatan</option>
      </select>
      <span class="field__hint">
        Untuk Pemeliharaan, Penghapusan, dan Pemanfaatan, wajib memilih aset BMD yang akan dikaitkan.
      </span>
    </div>

    {#if JENIS_REQUIRE_ASSET.includes(form.jenis as RkbmdItem['jenis'])}
      <div class="field span-2">
        <label class="field__label" for="rkbm-aset">Pilih Aset <span class="req">*</span></label>
        <div class="combobox" class:combobox--open={assetComboOpen}>
          <input
            id="rkbm-aset"
            class="input combobox__input"
            placeholder="Cari kode register atau nama aset…"
            bind:value={assetSearch}
            oninput={() => (assetComboOpen = true)}
            onfocus={() => (assetComboOpen = true)}
            onblur={() => (assetComboOpen = false)}
            onkeydown={(e) => {
              if (e.key === 'ArrowDown' && assetComboOpen) {
                e.preventDefault()
                assetHighlight = Math.min(assetHighlight + 1, filteredAssets.length - 1)
              } else if (e.key === 'ArrowUp' && assetComboOpen) {
                e.preventDefault()
                assetHighlight = Math.max(assetHighlight - 1, -1)
              } else if (e.key === 'Enter' && assetComboOpen && assetHighlight >= 0) {
                e.preventDefault()
                selectAsset(filteredAssets[assetHighlight])
              } else if (e.key === 'Escape') {
                assetComboOpen = false
                assetHighlight = -1
              }
            }}
            aria-label="Pilih aset BMD"
            aria-expanded={assetComboOpen}
            aria-controls="rkbm-aset-list"
          />
          <button
            type="button"
            class="combobox__toggle"
            onclick={() => { assetComboOpen = !assetComboOpen; if (assetComboOpen) assetHighlight = -1 }}
            aria-label="Buka daftar aset"
          >
            <Icon name="chevronDown" size={14} />
          </button>
          {#if assetComboOpen}
            <ul id="rkbm-aset-list" class="combobox__list" role="listbox" aria-label="Daftar aset">
              {#if filteredAssets.length === 0}
                <li class="combobox__empty">Tidak ada aset yang cocok</li>
              {:else}
                {#each filteredAssets as a, idx (a.id)}
                  <li
                    role="option"
                    class="combobox__option"
                    class:combobox__option--active={assetHighlight === idx}
                    class:combobox__option--selected={form.asetId === a.id}
                    aria-selected={form.asetId === a.id}
                    tabindex="0"
                    onmousemove={() => (assetHighlight = idx)}
                    onclick={() => selectAsset(a)}
                    onkeydown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        selectAsset(a)
                      }
                    }}
                  >
                    <span class="combobox__kode">{a.kodeRegister}</span>
                    <span class="combobox__nama">{a.nama}</span>
                    <span class="combobox__level">KIB {a.kib}</span>
                  </li>
                {/each}
              {/if}
            </ul>
          {/if}
        </div>
        <span class="field__hint">Pilih aset dari daftar inventaris BMD.</span>
      </div>
    {/if}
    <div class="field">
      <label class="field__label" for="rkbm-prioritas">Prioritas</label>
      <select id="rkbm-prioritas" class="select" bind:value={form.prioritas}>
        <option value="TINGGI">Tinggi</option>
        <option value="SEDANG">Sedang</option>
        <option value="RENDAH">Rendah</option>
      </select>
    </div>
    <div class="field">
      <label class="field__label" for="rkbm-jumlah">Jumlah</label>
      <input id="rkbm-jumlah" type="number" min="1" class="input" bind:value={form.jumlah} />
    </div>
    <div class="field">
      <label class="field__label" for="rkbm-satuan">Satuan</label>
      <select id="rkbm-satuan" class="select" bind:value={form.satuan}>
        <option>Unit</option><option>Buah</option><option>Set</option><option>Paket</option><option>m²</option>
      </select>
    </div>
    <div class="field span-2">
      <label class="field__label" for="rkbm-biaya">Estimasi Biaya (Rp)</label>
      <CurrencyInput id="rkbm-biaya" bind:value={form.estimasiBiaya} placeholder="0" />
    </div>
  </div>
  {#snippet footer()}
    <button class="btn" onclick={() => (showForm = false)} disabled={saving}>Batal</button>
    <button class="btn btn--primary" onclick={create} disabled={saving}>
      <Icon name="check" size={15} /> {saving ? 'Menyimpan…' : 'Ajukan Usulan'}
    </button>
  {/snippet}
</Modal>

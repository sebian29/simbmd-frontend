<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import type { FundingSource, Location, Skpd } from '$lib/types'
  import type { FundingSourceCreate, LocationCreate, SkpdCreate } from '$lib/types'
  import type { KodefikasiBarang, KodefikasiBarangCreate, KodefikasiLevel } from '$lib/types'
  import { KODEFIKASI_LEVEL_LABEL, KODEFIKASI_LEVEL_ORDER } from '$lib/types'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { canAddMasterData } from '$lib/master-data-permissions'
  import { formatRupiah, formatRupiahCompact, formatNumber, formatPercent } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import LocationPicker from '$lib/components/LocationPicker.svelte'
  import ImporModal from '$lib/components/ImporModal.svelte'
  import SkpdModal from '$lib/components/SkpdModal.svelte'
  import { router } from '$lib/router.svelte'
  import { parseLocationCoordinates } from '$lib/location-coordinates'

  type Tab = 'skpd' | 'lokasi' | 'dana' | 'kodefikasi'

  let tab = $state<Tab>('skpd')
  let q = $state('')
  let loading = $state(true)
  let error = $state('')

  let skpdList = $state<Skpd[]>([])
  let locations = $state<Location[]>([])
  let funding = $state<FundingSource[]>([])
  let kodefikasiList = $state<KodefikasiBarang[]>([])
  let addOpen = $state(false)
  let imporOpen = $state(false)
  let skpdDiubah = $state<Skpd | null>(null)
  let saving = $state(false)
  let createError = $state('')
  let skpdDraft = $state<SkpdCreate>({ kode: '', nama: '', singkatan: '', kepala: '', pengurusBarang: '' })
  let locationDraft = $state<LocationCreate>({ nama: '', alamat: '', skpdNama: '', jenis: 'GEDUNG' })
  let locationLatitude = $state<number | undefined>(undefined)
  let locationLongitude = $state<number | undefined>(undefined)
  let fundingDraft = $state({ kode: '', nama: '', tahun: '', pagu: '', realisasi: '' })
  let kodefikasiDraft = $state<KodefikasiBarangCreate>({
    kode: '',
    nama: '',
    level: 'AKUN',
    parentId: null,
    uraian: '',
    satuan: '',
    aktif: true,
  })
  let kodefikasiEdit = $state<KodefikasiBarang | null>(null)
  let editOpen = $state(false)
  let kodefikasiFilterLevel = $state<KodefikasiLevel | ''>('')

  /** Tingkatan induk yang diizinkan untuk setiap level anak. */
  const PARENT_LEVELS: Record<KodefikasiLevel, KodefikasiLevel[]> = {
    AKUN: [],
    KELOMPOK: ['AKUN'],
    JENIS: ['KELOMPOK'],
    OBJEK: ['JENIS'],
    RINCIAN_OBJEK: ['OBJEK'],
    SUB_RINCIAN_OBJEK: ['RINCIAN_OBJEK'],
    SUB_SUB_RINCIAN_OBJEK: ['SUB_RINCIAN_OBJEK'],
  }

  const validParents = $derived(
    kodefikasiList.filter(
      (p) =>
        p.level !== 'SUB_SUB_RINCIAN_OBJEK' &&
        (!kodefikasiDraft.level ||
          PARENT_LEVELS[kodefikasiDraft.level as KodefikasiLevel]?.includes(p.level)),
    ),
  )

  // Reset parent saat berubah level agar induk selaras dengan tingkatan yang dipilih.
  $effect(() => {
    if (kodefikasiDraft.level && PARENT_LEVELS[kodefikasiDraft.level as KodefikasiLevel]?.length === 0) {
      kodefikasiDraft.parentId = null
    }
  })

  const load = async () => {
    loading = true
    error = ''
    try {
      const [skpd, loc, dana, kodefikasi] = await Promise.all([
        api.master.skpd(),
        api.master.locations(),
        api.master.fundingSources(),
        api.kodefikasi.list({ size: 500 }),
      ])
      skpdList = skpd
      locations = loc
      funding = dana
      kodefikasiList = kodefikasi.content
    } catch (err) {
      error = (err as { messageForUser?: string }).messageForUser ?? 'Gagal memuat master data.'
    } finally {
      loading = false
    }
  }

  onMount(() => {
    const dariTautan = router.query.tab
    if (dariTautan === 'lokasi' || dariTautan === 'dana') tab = dariTautan
    void load()
  })

  const keyword = $derived(q.trim().toLowerCase())

  const filteredSkpd = $derived(
    skpdList.filter((item) => !keyword || `${item.nama} ${item.kode} ${item.singkatan} ${item.kepala}`.toLowerCase().includes(keyword)),
  )
  const filteredLocations = $derived(
    locations.filter((item) => !keyword || `${item.nama} ${item.alamat} ${item.skpdNama}`.toLowerCase().includes(keyword)),
  )
  const filteredFunding = $derived(
    funding.filter((item) => !keyword || `${item.nama} ${item.kode}`.toLowerCase().includes(keyword)),
  )
  const filteredKodefikasi = $derived(
    kodefikasiList.filter(
      (item) =>
        (!kodefikasiFilterLevel || item.level === kodefikasiFilterLevel) &&
        (!keyword || `${item.kode} ${item.nama} ${item.level}`.toLowerCase().includes(keyword)),
    ),
  )

  const totalNilai = $derived(skpdList.reduce((sum, item) => sum + item.nilaiAset, 0))

  const getParent = (id: string) => kodefikasiList.find((p) => p.id === id)

  const canAdd = $derived(canAddMasterData(auth.user?.role))
  const addLabel = $derived(
    tab === 'skpd'
      ? 'SKPD'
      : tab === 'lokasi'
        ? 'lokasi'
        : tab === 'dana'
          ? 'sumber dana'
          : 'kodefikasi barang',
  )

  const handleLocationSelect = (selected: { lat: number; lng: number; address: string }) => {
    locationLatitude = Number(selected.lat.toFixed(6))
    locationLongitude = Number(selected.lng.toFixed(6))
    if (selected.address) locationDraft.alamat = selected.address
  }

  const handleLocationClear = () => {
    locationLatitude = undefined
    locationLongitude = undefined
  }

  const openCreate = () => {
    if (!canAdd) return
    createError = ''
    skpdDraft = { kode: '', nama: '', singkatan: '', kepala: '', pengurusBarang: '', alamat: '', telepon: '' }
    locationDraft = { nama: '', alamat: '', skpdNama: '', jenis: 'GEDUNG' }
    locationLatitude = undefined
    locationLongitude = undefined
    fundingDraft = { kode: '', nama: '', tahun: String(new Date().getFullYear()), pagu: '', realisasi: '' }
    kodefikasiDraft = { kode: '', nama: '', level: 'AKUN', parentId: null, uraian: '', satuan: '', aktif: true }
    kodefikasiEdit = null
    addOpen = true
  }

  const closeCreate = () => {
    if (saving) return
    addOpen = false
    editOpen = false
    createError = ''
  }

  const openEdit = (item: KodefikasiBarang) => {
    if (!canAdd) return
    kodefikasiEdit = item
    kodefikasiDraft = {
      kode: item.kode,
      nama: item.nama,
      level: item.level,
      parentId: item.parentId,
      uraian: item.uraian ?? '',
      satuan: item.satuan ?? '',
      aktif: item.aktif,
    }
    addOpen = true
  }

  const hapusKodefikasi = async (item: KodefikasiBarang) => {
    if (!canAdd || !window.confirm(`Hapus kodefikasi ${item.kode} ${item.nama}?`)) return
    try {
      await api.kodefikasi.remove(item.id)
      kodefikasiList = kodefikasiList.filter((k) => k.id !== item.id)
      toast.success('Kodefikasi dihapus.')
    } catch (err) {
      toast.error((err as { messageForUser?: string }).messageForUser ?? 'Gagal menghapus kodefikasi.')
    }
  }

  const submitCreate = async (event: SubmitEvent) => {
    event.preventDefault()
    if (!canAdd || saving) return
    createError = ''

    let koordinat: Location['koordinat'] = undefined
    if (tab === 'lokasi') {
      try {
        koordinat = parseLocationCoordinates(locationLatitude, locationLongitude)
      } catch (err) {
        createError = (err as Error).message
        return
      }
    }

    saving = true
    try {
      if (tab === 'skpd') {
        const created = await api.master.createSkpd({
          kode: skpdDraft.kode.trim(),
          nama: skpdDraft.nama.trim(),
          singkatan: skpdDraft.singkatan.trim(),
          kepala: skpdDraft.kepala.trim(),
          pengurusBarang: skpdDraft.pengurusBarang.trim(),
          alamat: skpdDraft.alamat?.trim(),
          telepon: skpdDraft.telepon?.trim(),
        })
        skpdList = [created, ...skpdList]
      } else if (tab === 'lokasi') {
        const created = await api.master.createLocation({
          nama: locationDraft.nama.trim(),
          alamat: locationDraft.alamat.trim(),
          skpdNama: locationDraft.skpdNama,
          jenis: locationDraft.jenis,
          ...(locationDraft.luas !== undefined ? { luas: Number(locationDraft.luas) } : {}),
          koordinat,
        })
        locations = [created, ...locations]
      } else if (tab === 'dana') {
        const created = await api.master.createFundingSource({
          kode: fundingDraft.kode.trim(),
          nama: fundingDraft.nama.trim(),
          tahun: Number(fundingDraft.tahun),
          pagu: Number(fundingDraft.pagu),
          realisasi: Number(fundingDraft.realisasi),
        })
        funding = [created, ...funding]
      } else if (tab === 'kodefikasi') {
        const isKodefikasiEdit = !!kodefikasiEdit
        if (isKodefikasiEdit && kodefikasiEdit) {
          const updated = await api.kodefikasi.update(kodefikasiEdit.id, {
            kode: kodefikasiDraft.kode.trim(),
            nama: kodefikasiDraft.nama.trim(),
            parentId: kodefikasiDraft.parentId,
            uraian: (kodefikasiDraft.uraian ?? '').trim() || undefined,
            satuan: (kodefikasiDraft.satuan ?? '').trim() || undefined,
            aktif: kodefikasiDraft.aktif,
          })
          kodefikasiList = kodefikasiList.map((item) =>
            item.id === updated.id ? updated : item,
          )
        } else {
          const created = await api.kodefikasi.create({
            kode: kodefikasiDraft.kode.trim(),
            nama: kodefikasiDraft.nama.trim(),
            level: kodefikasiDraft.level,
            parentId: kodefikasiDraft.parentId,
            uraian: (kodefikasiDraft.uraian ?? '').trim() || undefined,
            satuan: (kodefikasiDraft.satuan ?? '').trim() || undefined,
            aktif: kodefikasiDraft.aktif,
          })
          kodefikasiList = [created, ...kodefikasiList]
        }
      } else {
        return
      }
      q = ''
      addOpen = false
      const wasEdit = tab === 'kodefikasi' && !!kodefikasiEdit
      kodefikasiEdit = null
      toast.success(`Data ${addLabel} berhasil ${wasEdit ? 'diperbarui' : 'ditambahkan'}.`)
    } catch (err) {
      createError = (err as { messageForUser?: string }).messageForUser ?? `Gagal menyimpan ${addLabel}.`
    } finally {
      saving = false
    }
  }
</script>

{#if imporOpen && tab !== 'kodefikasi'}
  <ImporModal jenis={tab} namaSkpd={skpdList.map((s) => s.nama)} onclose={() => (imporOpen = false)} onselesai={load} />
{/if}
{#if skpdDiubah}
  <SkpdModal skpd={skpdDiubah} onclose={() => (skpdDiubah = null)} onselesai={load} />
{/if}

<PageHeader
  title="Master Data"
  subtitle="Referensi SKPD, lokasi, sumber dana, dan kodefikasi barang milik daerah"
  icon="database"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Master Data' }]}
>
  <button class="btn btn--sm" onclick={load} disabled={loading}>
    <Icon name="refresh" size={15} /> Muat ulang
  </button>
  {#if canAdd && tab !== 'kodefikasi'}
    <button class="btn btn--sm" onclick={() => (imporOpen = true)}>Impor CSV</button>
  {/if}
  {#if canAdd}
    <button class="btn btn--primary btn--sm" onclick={openCreate}>
      <Icon name="plus" size={15} /> Tambah {addLabel}
    </button>
  {/if}
</PageHeader>

<div class="stat-grid mb-16">
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">SKPD</div>
        <div class="stat__value">{formatNumber(skpdList.length)}</div>
      </div>
      <div class="stat__icon"><Icon name="building" /></div>
    </div>
    <div class="stat__meta">Pengguna barang terdaftar</div>
  </div>
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Lokasi</div>
        <div class="stat__value">{formatNumber(locations.length)}</div>
      </div>
      <div class="stat__icon stat__icon--info"><Icon name="mapPin" /></div>
    </div>
    <div class="stat__meta">Gedung, ruangan, dan gudang</div>
  </div>
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Nilai Aset</div>
        <div class="stat__value">{formatRupiahCompact(totalNilai)}</div>
      </div>
      <div class="stat__icon stat__icon--success"><Icon name="coins" /></div>
    </div>
    <div class="stat__meta">Akumulasi seluruh SKPD</div>
  </div>
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Sumber Dana</div>
        <div class="stat__value">{formatNumber(funding.length)}</div>
      </div>
      <div class="stat__icon stat__icon--purple"><Icon name="layers" /></div>
    </div>
    <div class="stat__meta">Tahun anggaran aktif</div>
  </div>
</div>

{#if error}
  <div class="note note--danger mb-16">
    <Icon name="alert" /><div class="grow">{error}</div>
    <button class="btn btn--sm" onclick={load}>Coba lagi</button>
  </div>
{/if}

<div class="card">
  <div class="card__body" style="padding:12px 16px;border-bottom:1px solid var(--border)">
    <div class="row row--between gap-8 row--wrap">
      <div class="tabs" style="border:0;padding:0">
        <button class="tab" class:is-active={tab === 'skpd'} onclick={() => (tab = 'skpd')}>SKPD</button>
        <button class="tab" class:is-active={tab === 'lokasi'} onclick={() => (tab = 'lokasi')}>Lokasi</button>
        <button class="tab" class:is-active={tab === 'dana'} onclick={() => (tab = 'dana')}>Sumber Dana</button>
        <button class="tab" class:is-active={tab === 'kodefikasi'} onclick={() => (tab = 'kodefikasi')}>Kodefikasi Barang</button>
      </div>
      {#if tab !== 'kodefikasi'}
        <div class="input-group" style="max-width:300px">
          <Icon name="search" />
          <input class="input" placeholder="Cari data referensi…" aria-label="Cari data referensi" bind:value={q} />
        </div>
      {/if}
      {#if tab === 'kodefikasi'}
        <div class="input-group" style="max-width:260px">
          <Icon name="filter" />
          <select aria-label="Saring level kodefikasi" class="select" style="width:100%" value={kodefikasiFilterLevel} onchange={(e) => (kodefikasiFilterLevel = e.currentTarget.value as KodefikasiLevel | '')}>
            <option value="">Semua level</option>
            {#each KODEFIKASI_LEVEL_ORDER as level (level)}
              <option value={level}>{KODEFIKASI_LEVEL_LABEL[level as KodefikasiLevel]}</option>
            {/each}
          </select>
        </div>
        <div class="input-group" style="max-width:300px">
          <Icon name="search" />
          <input class="input" placeholder="Cari kode/nama…" aria-label="Cari kode/nama" bind:value={q} />
        </div>
      {/if}
    </div>
  </div>

  {#if loading}
    <div class="card__body">
      {#each Array(5) as _, i (i)}
        <div class="skeleton mb-8" style="height:34px"></div>
      {/each}
    </div>
  {:else if tab === 'skpd'}
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Kode</th><th>Nama SKPD</th><th>Kepala</th><th>Pengurus Barang</th><th class="text-right">Jumlah Aset</th><th class="text-right">Nilai Aset</th><th>Status</th><th>Alamat kantor</th></tr>
        </thead>
        <tbody>
          {#each filteredSkpd as item (item.id)}
            <tr>
              <td class="mono">{item.kode}</td>
              <td>
                <div class="primary">{item.nama}</div>
                <div class="text-xs text-muted">{item.singkatan}</div>
              </td>
              <td><div class="truncate" style="max-width:190px">{item.kepala}</div></td>
              <td><div class="truncate" style="max-width:170px">{item.pengurusBarang}</div></td>
              <td class="text-right">{formatNumber(item.jumlahAset)}</td>
              <td class="text-right nowrap">{formatRupiah(item.nilaiAset)}</td>
              <td>
                <span class="badge badge--{item.aktif ? 'success' : 'neutral'} badge--dot badge--sm">
                  {item.aktif ? 'Aktif' : 'Nonaktif'}
                </span>
              </td>
              <td>
                <div class="truncate" style="max-width:220px">{item.alamat || 'Memakai alamat daerah'}</div>
                {#if canAdd}
                  <button class="btn btn--sm" onclick={() => (skpdDiubah = item)} aria-label="Ubah data kantor {item.nama}">Ubah</button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if filteredSkpd.length === 0}
        <div class="empty">
          <div class="empty__title">Tidak ada SKPD yang cocok</div>
          {#if canAdd}<button class="btn btn--primary" onclick={openCreate}>Tambah SKPD</button>{/if}
        </div>
      {/if}
    </div>
  {:else if tab === 'lokasi'}
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Nama Lokasi</th><th>SKPD</th><th>Jenis</th><th>Alamat</th><th>Koordinat</th><th class="text-right">Luas</th></tr>
        </thead>
        <tbody>
          {#each filteredLocations as item (item.id)}
            <tr>
              <td class="primary">{item.nama}</td>
              <td><div class="truncate" style="max-width:200px">{item.skpdNama}</div></td>
              <td><span class="badge badge--outline badge--sm">{item.jenis}</span></td>
              <td><div class="truncate" style="max-width:280px">{item.alamat}</div></td>
              <td>
                {#if item.koordinat}
                  <div class="mono text-xs">{item.koordinat.lat.toFixed(6)}</div>
                  <div class="mono text-xs text-muted">{item.koordinat.lng.toFixed(6)}</div>
                {:else}
                  <span class="text-xs text-muted">Belum ditentukan</span>
                {/if}
              </td>
              <td class="text-right nowrap">{item.luas ? `${formatNumber(item.luas)} m²` : '-'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if filteredLocations.length === 0}
        <div class="empty">
          <div class="empty__title">Tidak ada lokasi yang cocok</div>
          {#if canAdd}<button class="btn btn--primary" onclick={openCreate}>Tambah lokasi</button>{/if}
        </div>
      {/if}
    </div>
  {:else if tab === 'dana'}
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Kode</th><th>Sumber Dana</th><th>Tahun</th><th class="text-right">Pagu</th><th class="text-right">Realisasi</th><th style="width:180px">Serapan</th></tr>
        </thead>
        <tbody>
          {#each filteredFunding as item (item.id)}
            {@const pct = Math.round((item.realisasi / Math.max(1, item.pagu)) * 100)}
            <tr>
              <td class="mono">{item.kode}</td>
              <td class="primary">{item.nama}</td>
              <td>{item.tahun}</td>
              <td class="text-right nowrap">{formatRupiah(item.pagu)}</td>
              <td class="text-right nowrap">{formatRupiah(item.realisasi)}</td>
              <td>
                <div class="row gap-8">
                  <div class="progress progress--sm grow">
                    <div class="progress__bar" class:progress__bar--success={pct >= 80} style="width:{Math.min(100, pct)}%"></div>
                  </div>
                  <span class="text-xs nowrap">{formatPercent(pct)}</span>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if filteredFunding.length === 0}
        <div class="empty">
          <div class="empty__title">Tidak ada sumber dana yang cocok</div>
          {#if canAdd}<button class="btn btn--primary" onclick={openCreate}>Tambah sumber dana</button>{/if}
        </div>
      {/if}
    </div>
  {:else if tab === 'kodefikasi'}
    <div class="card__body">
      <div class="note mb-16">
        <Icon name="database" />
        <span>
          Kodefikasi Barang Milik Daerah sesuai Permendagri 108/2016 terdiri atas 7 tingkatan:
          Akun, Kelompok, Jenis, Objek, Rincian Objek, Sub Rincian Objek, dan Sub-sub Rincian Objek.
        </span>
      </div>
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama</th>
              <th class="text-center">Level</th>
              <th>Induk</th>
              <th class="text-center">Satuan</th>
              <th class="text-center">Status</th>
              <th class="text-right">Aksi</th>
            </tr>
          </thead>
          <tbody>
            {#each filteredKodefikasi as item (item.id)}
              <tr>
                <td class="mono primary">{item.kode}</td>
                <td class="truncate" style="max-width:260px">{item.nama}</td>
                <td class="text-center">
                  <span class="badge badge--outline badge--sm">{KODEFIKASI_LEVEL_LABEL[item.level]}</span>
                </td>
                <td class="truncate" style="max-width:200px">
                  {#if item.parentId}
                    {@const parent = getParent(item.parentId)}
                    {#if parent}
                      <span class="mono text-xs">{parent.kode}</span>
                      <div class="text-xs text-muted">{parent.nama}</div>
                    {/if}
                  {/if}
                  {#if !item.parentId}<span class="text-xs text-muted">(root)</span>{/if}
                </td>
                <td class="text-center">
                  {#if item.satuan}<span class="badge badge--outline badge--sm">{item.satuan}</span>{:else}<span class="text-xs text-muted">-</span>{/if}
                </td>
                <td class="text-center">
                  <span class="badge badge--{item.aktif ? 'success' : 'neutral'} badge--dot badge--sm">
                    {item.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td class="text-right">
                  <div class="cell-actions">
                    <button class="btn btn--soft btn--icon btn--sm" onclick={() => openEdit(item)} aria-label="Ubah {item.nama}" title="Ubah" type="button">
                      <Icon name="edit" size={14} />
                    </button>
                    <button class="btn btn--danger-ghost btn--icon btn--sm" onclick={() => hapusKodefikasi(item)} aria-label="Hapus {item.nama}" title="Hapus" type="button">
                      <Icon name="trash" size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if filteredKodefikasi.length === 0}
        <div class="empty">
          <div class="empty__title">Tidak ada kodefikasi barang</div>
          {#if canAdd}<button class="btn btn--primary" onclick={openCreate}>Tambah kodefikasi</button>{/if}
        </div>
      {/if}
      </div> <!-- card__body -->
  {/if}
</div>

<Modal
  open={addOpen}
  title="{kodefikasiEdit ? 'Ubah' : 'Tambah'} {addLabel}"
  subtitle={kodefikasiEdit ? 'Perbarui data referensi.' : 'Isi data referensi yang akan ditambahkan.'}
  onclose={closeCreate}
>
  <form id="master-data-create" class="master-form" onsubmit={submitCreate}>
    {#if tab === 'skpd'}
      <div class="field">
        <label class="field__label" for="master-skpd-code">Kode SKPD <span class="req">*</span></label>
        <input id="master-skpd-code" class="input" bind:value={skpdDraft.kode} required maxlength="30" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field__label" for="master-skpd-name">Nama SKPD <span class="req">*</span></label>
        <input id="master-skpd-name" class="input" bind:value={skpdDraft.nama} required maxlength="160" autocomplete="organization" />
      </div>
      <div class="field">
        <label class="field__label" for="master-skpd-short">Singkatan <span class="req">*</span></label>
        <input id="master-skpd-short" class="input" bind:value={skpdDraft.singkatan} required maxlength="30" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field__label" for="master-skpd-head">Kepala SKPD <span class="req">*</span></label>
        <input id="master-skpd-head" class="input" bind:value={skpdDraft.kepala} required maxlength="120" autocomplete="name" />
      </div>
      <div class="field">
        <label class="field__label" for="master-skpd-manager">Pengurus Barang <span class="req">*</span></label>
        <input id="master-skpd-manager" class="input" bind:value={skpdDraft.pengurusBarang} required maxlength="120" autocomplete="name" />
      </div>
      <div class="field">
        <label class="field__label" for="master-skpd-address">Alamat kantor</label>
        <input id="master-skpd-address" class="input" bind:value={skpdDraft.alamat} maxlength="200" />
      </div>
      <div class="field">
        <label class="field__label" for="master-skpd-phone">Telepon</label>
        <input id="master-skpd-phone" class="input" type="tel" bind:value={skpdDraft.telepon} maxlength="40" />
      </div>
    {:else if tab === 'lokasi'}
      <div class="field">
        <label class="field__label" for="master-location-name">Nama lokasi <span class="req">*</span></label>
        <input id="master-location-name" class="input" bind:value={locationDraft.nama} required maxlength="120" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field__label" for="master-location-skpd">SKPD <span class="req">*</span></label>
        <select id="master-location-skpd" class="select" bind:value={locationDraft.skpdNama} required>
          <option value="" disabled>Pilih SKPD</option>
          {#each skpdList as item (item.id)}
            <option value={item.nama}>{item.nama}</option>
          {/each}
        </select>
        {#if skpdList.length === 0}<span class="field__hint">Tambahkan SKPD sebelum membuat lokasi.</span>{/if}
      </div>
      <div class="field">
        <label class="field__label" for="master-location-type">Jenis lokasi <span class="req">*</span></label>
        <select id="master-location-type" class="select" bind:value={locationDraft.jenis} required>
          <option value="GEDUNG">Gedung</option>
          <option value="TANAH">Tanah</option>
          <option value="RUANGAN">Ruangan</option>
          <option value="GUDANG">Gudang</option>
          <option value="LAINNYA">Lainnya</option>
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="master-location-address">Alamat <span class="req">*</span></label>
        <input id="master-location-address" class="input" bind:value={locationDraft.alamat} required maxlength="240" autocomplete="street-address" />
      </div>
      <div class="field">
        <label class="field__label" for="master-location-area">Luas (m²)</label>
        <input id="master-location-area" class="input" type="number" min="0" step="any" bind:value={locationDraft.luas} />
      </div>
      <div class="field">
        <label class="field__label" for="master-location-latitude">Latitude</label>
        <input id="master-location-latitude" class="input mono" type="number" min="-90" max="90" step="any" placeholder="-6.917500" bind:value={locationLatitude} />
        <span class="field__hint">Rentang -90 sampai 90</span>
      </div>
      <div class="field">
        <label class="field__label" for="master-location-longitude">Longitude</label>
        <input id="master-location-longitude" class="input mono" type="number" min="-180" max="180" step="any" placeholder="107.619100" bind:value={locationLongitude} />
        <span class="field__hint">Rentang -180 sampai 180</span>
      </div>
      <div class="field master-form__map">
        <div class="field__label">Peta lokasi</div>
        <p class="field__hint">Cari alamat, pilih titik pada peta, geser marker, atau gunakan GPS. Alamat hasil peta mengisi kolom alamat.</p>
        <LocationPicker
          latitude={locationLatitude}
          longitude={locationLongitude}
          address={locationDraft.alamat}
          onSelectLocation={handleLocationSelect}
          onClearLocation={handleLocationClear}
          height="260px"
        />
      </div>
    {:else if tab === 'dana'}
      <div class="field">
        <label class="field__label" for="master-funding-code">Kode sumber dana <span class="req">*</span></label>
        <input id="master-funding-code" class="input" bind:value={fundingDraft.kode} required maxlength="30" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field__label" for="master-funding-name">Nama sumber dana <span class="req">*</span></label>
        <input id="master-funding-name" class="input" bind:value={fundingDraft.nama} required maxlength="120" autocomplete="off" />
      </div>
      <div class="field">
        <label class="field__label" for="master-funding-year">Tahun anggaran <span class="req">*</span></label>
        <input id="master-funding-year" class="input" type="number" min="2000" max="2100" step="1" bind:value={fundingDraft.tahun} required />
      </div>
      <div class="field">
        <label class="field__label" for="master-funding-budget">Pagu (rupiah) <span class="req">*</span></label>
        <input id="master-funding-budget" class="input" type="number" min="0" step="1" bind:value={fundingDraft.pagu} required />
      </div>
      <div class="field">
        <label class="field__label" for="master-funding-realization">Realisasi (rupiah) <span class="req">*</span></label>
        <input id="master-funding-realization" class="input" type="number" min="0" step="1" bind:value={fundingDraft.realisasi} required />
      </div>
    {:else if tab === 'kodefikasi'}
      <div class="field span-2">
        <label class="field__label" for="kodefikasi-kode">Kode Rekening <span class="req">*</span></label>
        <input
          id="kodefikasi-kode"
          class="input mono"
          bind:value={kodefikasiDraft.kode}
          required
          maxlength="30"
          placeholder="1.3.2.02.01"
          autocomplete="off"
        />
      </div>
      <div class="field span-2">
        <label class="field__label" for="kodefikasi-nama">Nama Rekening <span class="req">*</span></label>
        <input
          id="kodefikasi-nama"
          class="input"
          bind:value={kodefikasiDraft.nama}
          required
          maxlength="160"
          autocomplete="off"
        />
      </div>
      <div class="field">
        <label class="field__label" for="kodefikasi-level">Tingkatan <span class="req">*</span></label>
        <select id="kodefikasi-level" class="select" bind:value={kodefikasiDraft.level} required>
          {#each KODEFIKASI_LEVEL_ORDER as level (level)}
            <option value={level}>{KODEFIKASI_LEVEL_LABEL[level as KodefikasiLevel]}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="kodefikasi-parent">Induk (Parent) <span class="field__hint" style="font-weight:normal">kosongkan untuk root</span></label>
        <select id="kodefikasi-parent" class="select" bind:value={kodefikasiDraft.parentId}>
          <option value="">Root (tidak memiliki induk)</option>
          {#each validParents as parent (parent.id)}
            {#if parent.id !== kodefikasiEdit?.id}
              <option value={parent.id}>{parent.kode} · {parent.nama}</option>
            {/if}
          {/each}
        </select>
        <span class="field__hint">
          Pilih induk sesuai tingkatan yang dipilih. Maksimal 7 tingkatan (Akun → Kelompok → Jenis → Objek → Rincian Objek → Sub Rincian Objek → Sub-sub Rincian Objek).
        </span>
      </div>
      <div class="field">
        <label class="field__label" for="kodefikasi-satuan">Satuan</label>
        <input id="kodefikasi-satuan" class="input" bind:value={kodefikasiDraft.satuan} placeholder="Unit, Buah, m²" />
      </div>
      <div class="field span-2">
        <label class="field__label" for="kodefikasi-uraian">Uraian</label>
        <textarea id="kodefikasi-uraian" class="textarea" rows="2" bind:value={kodefikasiDraft.uraian} placeholder="Deskripsi singkat rekening ini"></textarea>
      </div>
      <div class="field">
        <label class="field__label" for="kodefikasi-aktif">Status</label>
        <select id="kodefikasi-aktif" class="select" bind:value={kodefikasiDraft.aktif}>
          <option value={true}>Aktif</option>
          <option value={false}>Nonaktif</option>
        </select>
      </div>
    {/if}
    {#if createError}
      <div class="note note--danger" role="alert"><Icon name="alert" /><span>{createError}</span></div>
    {/if}
  </form>
  {#snippet footer()}
    <button class="btn master-form__action" type="button" onclick={closeCreate} disabled={saving}>Batal</button>
    <button class="btn btn--primary master-form__action" type="submit" form="master-data-create" disabled={saving || (tab === 'lokasi' && skpdList.length === 0)}>
      {saving ? 'Menyimpan…' : 'Simpan data'}
    </button>
  {/snippet}
</Modal>

<div class="permendagri-note mt-16">
  <Icon name="shield" size={16} />
  <span>
    Penambahan SKPD, lokasi, dan sumber dana tersedia untuk Admin BMD dan Super Admin. Kodefikasi KIB mengikuti referensi resmi dan tidak dapat ditambah dari layar ini.
  </span>
</div>

<style>
  .master-form { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .master-form :global(.input), .master-form :global(.select) { min-height: 44px; height: 44px; }
  .master-form .note { grid-column: 1 / -1; }
  .master-form__map { grid-column: 1 / -1; min-width: 0; }
  .master-form__action { min-height: 44px; }
  @media (max-width: 560px) {
    .master-form { grid-template-columns: 1fr; }
    .master-form .note, .master-form__map { grid-column: auto; }
  }
</style>

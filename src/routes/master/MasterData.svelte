<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import type { FundingSource, Location, Skpd } from '$lib/types'
  import type { FundingSourceCreate, LocationCreate, UnitOrganisasi } from '$lib/types'
  import type { KodefikasiBarang, KodefikasiBarangCreate, KodefikasiLevel } from '$lib/types'
  import { KODEFIKASI_LEVEL_LABEL, KODEFIKASI_LEVEL_ORDER } from '$lib/types'
  import { createPager } from '$lib/utils/pager.svelte'
  import Pagination from '$lib/components/Pagination.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { canAddMasterData } from '$lib/master-data-permissions'
  import { formatRupiah, formatRupiahCompact, formatNumber, formatPercent } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import LocationPicker from '$lib/components/LocationPicker.svelte'
  import ImporModal from '$lib/components/ImporModal.svelte'
  import OrganisasiMaster from '$lib/components/OrganisasiMaster.svelte'
  import { router } from '$lib/router.svelte'
  import { parseLocationCoordinates } from '$lib/location-coordinates'
  import { berpagu } from '$lib/sumber-dana'
  import CurrencyInput from '$lib/components/CurrencyInput.svelte'
  import { CARA_PEROLEHAN_LABEL, type CaraPerolehan } from '$lib/types'

  type Tab = 'skpd' | 'lokasi' | 'dana' | 'kodefikasi'

  let tab = $state<Tab>('skpd')
  let q = $state('')
  let loading = $state(true)
  let error = $state('')

  let skpdList = $state<Skpd[]>([])
  let locations = $state<Location[]>([])
  let funding = $state<FundingSource[]>([])
  let addOpen = $state(false)
  let imporOpen = $state(false)
  let unitList = $state<UnitOrganisasi[]>([])
  let organisasi = $state<OrganisasiMaster>()
  let saving = $state(false)
  let createError = $state('')
  let locationDraft = $state<LocationCreate>({ nama: '', alamat: '', skpdNama: '', jenis: 'GEDUNG' })
  let locationLatitude = $state<number | undefined>(undefined)
  let locationLongitude = $state<number | undefined>(undefined)
  let fundingDraft = $state({ kode: '', nama: '', tahun: '', jenis: 'APBD' as CaraPerolehan, pagu: 0 })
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

  /* Kodefikasi disaring dan dipaginasi di server; daftar penuh bisa ribuan baris. */
  let kodQ = $state('')
  let kodQTerpakai = $state('')
  let kodLevel = $state<KodefikasiLevel | ''>('')
  let kodStatus = $state<'' | 'true' | 'false'>('')
  const kodPager = createPager<KodefikasiBarang>((query) => api.kodefikasi.list(query), { size: 25, sort: 'kode,asc' })
  const kodFilter = $derived({ q: kodQTerpakai || undefined, level: kodLevel || undefined, aktif: kodStatus || undefined })
  const kodFilterAktif = $derived(!!(kodQ || kodLevel || kodStatus))
  const muatKodefikasi = () => kodPager.load(kodFilter)

  $effect(() => {
    if (tab !== 'kodefikasi') return
    void kodPager.load(kodFilter)
  })

  // Pencarian menunggu jeda mengetik supaya server tidak dipanggil di setiap huruf.
  $effect(() => {
    const nilai = kodQ.trim()
    if (nilai === kodQTerpakai) return
    const t = setTimeout(() => {
      kodQTerpakai = nilai
      kodPager.reset()
    }, 300)
    return () => clearTimeout(t)
  })

  const ubahFilterKod = (aksi: () => void) => {
    aksi()
    kodPager.reset()
  }

  const resetFilterKod = () => {
    kodQ = ''
    kodQTerpakai = ''
    kodLevel = ''
    kodStatus = ''
    kodPager.reset()
  }

  /** Induk dicari di server menurut level yang dipilih; hanya 50 teratas dimuat. */
  let indukOpsi = $state<KodefikasiBarang[]>([])
  let indukQ = $state('')
  const levelInduk = $derived(KODEFIKASI_LEVEL_ORDER[KODEFIKASI_LEVEL_ORDER.indexOf(kodefikasiDraft.level as KodefikasiLevel) - 1] as KodefikasiLevel | undefined)
  const opsiInduk = $derived.by(() => {
    const dipilih = kodefikasiDraft.parentId
    if (!dipilih || indukOpsi.some((p) => p.id === dipilih) || kodefikasiEdit?.parentId !== dipilih) return indukOpsi
    return [{ id: dipilih, kode: kodefikasiEdit.parentKode ?? '', nama: kodefikasiEdit.parentNama ?? '' } as KodefikasiBarang, ...indukOpsi]
  })

  $effect(() => {
    if (!addOpen || tab !== 'kodefikasi' || !levelInduk) {
      indukOpsi = []
      return
    }
    const level = levelInduk
    const q = indukQ.trim()
    const t = setTimeout(async () => {
      try {
        indukOpsi = (await api.kodefikasi.list({ level, aktif: true, q: q || undefined, size: 50, sort: 'kode,asc' })).content
      } catch {
        indukOpsi = []
      }
    }, 250)
    return () => clearTimeout(t)
  })

  const load = async () => {
    loading = true
    error = ''
    try {
      const [skpd, loc, dana, unit] = await Promise.all([
        api.master.skpd(),
        api.master.locations(),
        api.master.fundingSources(),
        api.master.organisasi(),
      ])
      unitList = unit
      skpdList = skpd
      locations = loc
      funding = dana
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

  // Kuasa dan sub kuasa milik SKPD yang dipilih pada form lokasi.
  const unitLokasi = $derived.by(() => {
    const skpd = skpdList.find((s) => s.nama === locationDraft.skpdNama)
    return skpd ? unitList.filter((u) => u.kode.startsWith(`${skpd.kode}.`) && u.aktif) : []
  })
  const filteredLocations = $derived(
    locations.filter((item) => !keyword || `${item.nama} ${item.alamat} ${item.skpdNama}`.toLowerCase().includes(keyword)),
  )
  const filteredFunding = $derived(
    funding.filter((item) => !keyword || `${item.nama} ${item.kode}`.toLowerCase().includes(keyword)),
  )

  const totalNilai = $derived(skpdList.reduce((sum, item) => sum + item.nilaiAset, 0))

  const canAdd = $derived(canAddMasterData(auth.user?.role))
  const addLabel = $derived(
    tab === 'skpd'
      ? 'unit'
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
    if (tab === 'skpd') return organisasi?.tambah()
    createError = ''
    locationDraft = { nama: '', alamat: '', skpdNama: '', jenis: 'GEDUNG' }
    locationLatitude = undefined
    locationLongitude = undefined
    fundingDraft = { kode: '', nama: '', tahun: String(new Date().getFullYear()), jenis: 'APBD', pagu: 0 }
    kodefikasiDraft = { kode: '', nama: '', level: 'AKUN', parentId: null, uraian: '', satuan: '', aktif: true }
    kodefikasiEdit = null
    indukQ = ''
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
    indukQ = ''
    addOpen = true
  }

  const hapusKodefikasi = async (item: KodefikasiBarang) => {
    if (!canAdd || !window.confirm(`Hapus kodefikasi ${item.kode} ${item.nama}?`)) return
    try {
      await api.kodefikasi.remove(item.id)
      toast.success('Kodefikasi dihapus.')
      // Halaman terakhir yang habis mundur satu halaman.
      if (kodPager.items.length === 1) kodPager.setPage(kodPager.page - 1)
      await muatKodefikasi()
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
      if (tab === 'lokasi') {
        const created = await api.master.createLocation({
          nama: locationDraft.nama.trim(),
          alamat: locationDraft.alamat.trim(),
          skpdNama: locationDraft.skpdNama,
          jenis: locationDraft.jenis,
          unitId: locationDraft.unitId || undefined,
          ...(locationDraft.luas !== undefined ? { luas: Number(locationDraft.luas) } : {}),
          koordinat,
        })
        locations = [created, ...locations]
      } else if (tab === 'dana') {
        const created = await api.master.createFundingSource({
          kode: fundingDraft.kode.trim(),
          nama: fundingDraft.nama.trim(),
          tahun: Number(fundingDraft.tahun),
          jenis: fundingDraft.jenis,
          pagu: berpagu(fundingDraft.jenis) ? Number(fundingDraft.pagu) : 0,
        })
        funding = [created, ...funding]
      } else if (tab === 'kodefikasi') {
        const isKodefikasiEdit = !!kodefikasiEdit
        if (isKodefikasiEdit && kodefikasiEdit) {
          await api.kodefikasi.update(kodefikasiEdit.id, {
            kode: kodefikasiDraft.kode.trim(),
            nama: kodefikasiDraft.nama.trim(),
            parentId: kodefikasiDraft.parentId || null,
            uraian: (kodefikasiDraft.uraian ?? '').trim() || undefined,
            satuan: (kodefikasiDraft.satuan ?? '').trim() || undefined,
            aktif: kodefikasiDraft.aktif,
          })
        } else {
          await api.kodefikasi.create({
            kode: kodefikasiDraft.kode.trim(),
            nama: kodefikasiDraft.nama.trim(),
            level: kodefikasiDraft.level,
            parentId: kodefikasiDraft.parentId || null,
            uraian: (kodefikasiDraft.uraian ?? '').trim() || undefined,
            satuan: (kodefikasiDraft.satuan ?? '').trim() || undefined,
            aktif: kodefikasiDraft.aktif,
          })
        }
        await muatKodefikasi()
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

{#if imporOpen}
  <ImporModal jenis={tab} rujukan={tab === 'skpd' ? unitList.map((u) => u.kode) : skpdList.map((s) => s.nama)} onclose={() => (imporOpen = false)} onselesai={() => (tab === 'kodefikasi' ? muatKodefikasi() : (organisasi?.muat(), load()))} />
{/if}

<PageHeader
  title="Master Data"
  subtitle="Referensi SKPD, lokasi, sumber dana, dan kodefikasi barang milik daerah"
  icon="database"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Master Data' }]}
>
  <button class="btn btn--sm" onclick={() => (tab === 'kodefikasi' ? muatKodefikasi() : (organisasi?.muat(), load()))} disabled={loading || (tab === 'kodefikasi' && kodPager.loading)}>
    <Icon name="refresh" size={15} /> Muat ulang
  </button>
  {#if canAdd}
    <button class="btn btn--sm" onclick={() => (imporOpen = true)}>Impor Excel/CSV</button>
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
        <button class="tab" class:is-active={tab === 'skpd'} onclick={() => { tab = 'skpd'; q = '' }}>Organisasi</button>
        <button class="tab" class:is-active={tab === 'lokasi'} onclick={() => { tab = 'lokasi'; q = '' }}>Lokasi</button>
        <button class="tab" class:is-active={tab === 'dana'} onclick={() => { tab = 'dana'; q = '' }}>Sumber Dana</button>
        <button class="tab" class:is-active={tab === 'kodefikasi'} onclick={() => { tab = 'kodefikasi'; q = '' }}>Kodefikasi Barang</button>
      </div>
      {#if tab === 'lokasi' || tab === 'dana'}
        <div class="input-group" style="max-width:300px">
          <Icon name="search" />
          <input class="input" placeholder="Cari data referensi…" aria-label="Cari data referensi" bind:value={q} />
        </div>
      {/if}
      {#if tab === 'kodefikasi'}
        <div class="row gap-8 row--wrap kod-filter">
          <div class="input-group kod-filter__cari">
            <Icon name="search" />
            <input class="input" placeholder="Cari kode atau nama…" aria-label="Cari kode atau nama" bind:value={kodQ} />
          </div>
          <select class="select kod-filter__pilih" aria-label="Saring menurut tingkatan" value={kodLevel} onchange={(e) => ubahFilterKod(() => (kodLevel = e.currentTarget.value as KodefikasiLevel | ''))}>
            <option value="">Semua tingkatan</option>
            {#each KODEFIKASI_LEVEL_ORDER as level (level)}
              <option value={level}>{KODEFIKASI_LEVEL_LABEL[level]}</option>
            {/each}
          </select>
          <select class="select kod-filter__pilih" aria-label="Saring menurut status" value={kodStatus} onchange={(e) => ubahFilterKod(() => (kodStatus = e.currentTarget.value as '' | 'true' | 'false'))}>
            <option value="">Semua status</option>
            <option value="true">Aktif</option>
            <option value="false">Nonaktif</option>
          </select>
          {#if kodFilterAktif}
            <button class="btn btn--sm" type="button" onclick={resetFilterKod}>Reset filter</button>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {#if tab === 'skpd'}
    <OrganisasiMaster bind:this={organisasi} bolehUbah={canAdd} onberubah={load} />
  {:else if loading}
    <div class="card__body">
      {#each Array(5) as _, i (i)}
        <div class="skeleton mb-8" style="height:34px"></div>
      {/each}
    </div>
  {:else if tab === 'lokasi'}
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Nama Lokasi</th><th>SKPD</th><th>Kuasa pengguna</th><th>Jenis</th><th>Alamat</th><th>Koordinat</th><th class="text-right">Luas</th></tr>
        </thead>
        <tbody>
          {#each filteredLocations as item (item.id)}
            <tr>
              <td class="primary">{item.nama}</td>
              <td><div class="truncate" style="max-width:200px">{item.skpdNama}</div></td>
              <td>
                {#if item.unitNama}
                  <div>{item.unitNama}</div>
                  <div class="mono text-xs text-muted nowrap">{item.kodeKuasa} / {item.kodeSubKuasa}</div>
                {:else}
                  <span class="text-xs text-muted">Langsung di bawah SKPD</span>
                {/if}
              </td>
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
    <div class="card__body">
      <div class="note">
        <Icon name="database" />
        <span>Realisasi tidak diisi manual. Angkanya dijumlahkan dari nilai perolehan aset yang memakai sumber dana tersebut pada tahun yang sama, di luar biaya pemeliharaan. Angka ini belum dicocokkan dengan Laporan Realisasi Anggaran dari sistem keuangan.</span>
      </div>
    </div>
    <div class="table-wrap">
      <table class="table">
        <thead>
          <tr><th>Kode</th><th>Sumber Dana</th><th>Cara perolehan</th><th>Tahun</th><th class="text-right">Pagu</th><th class="text-right">Realisasi</th><th style="width:180px">Serapan</th></tr>
        </thead>
        <tbody>
          {#each filteredFunding as item (item.id)}
            {@const pct = Math.round((item.realisasi / Math.max(1, item.pagu)) * 100)}
            <tr>
              <td class="mono">{item.kode}</td>
              <td class="primary">{item.nama}</td>
              <td>{CARA_PEROLEHAN_LABEL[item.jenis]}</td>
              <td>{item.tahun}</td>
              <td class="text-right nowrap">{berpagu(item.jenis) ? formatRupiah(item.pagu) : 'Tanpa pagu'}</td>
              <td class="text-right nowrap">{formatRupiah(item.realisasi)}</td>
              <td>
                {#if berpagu(item.jenis)}
                  <div class="row gap-8">
                    <div class="progress progress--sm grow">
                      <div class="progress__bar" class:progress__bar--success={pct >= 80} style="width:{Math.min(100, pct)}%"></div>
                    </div>
                    <span class="text-xs nowrap">{formatPercent(pct)}</span>
                  </div>
                {:else}
                  <span class="text-xs text-muted">-</span>
                {/if}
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
      {#if kodPager.error}
        <div class="note note--danger mb-16" role="alert">
          <Icon name="alert" /><div class="grow">{kodPager.error}</div>
          <button class="btn btn--sm" onclick={muatKodefikasi}>Coba lagi</button>
        </div>
      {/if}
      <div class="table-wrap" aria-busy={kodPager.loading}>
        <table class="table">
          <thead>
            <tr>
              <th>Kode</th>
              <th>Nama</th>
              <th class="text-center">Level</th>
              <th>Induk</th>
              <th class="text-center">Satuan</th>
              <th class="text-center">Status</th>
              {#if canAdd}<th class="text-right">Aksi</th>{/if}
            </tr>
          </thead>
          <tbody class:is-memuat={kodPager.loading}>
            {#each kodPager.items as item (item.id)}
              <tr>
                <td class="mono primary">{item.kode}</td>
                <td class="truncate" style="max-width:260px">{item.nama}</td>
                <td class="text-center">
                  <span class="badge badge--outline badge--sm">{KODEFIKASI_LEVEL_LABEL[item.level]}</span>
                </td>
                <td class="truncate" style="max-width:200px">
                  {#if item.parentKode}
                    <span class="mono text-xs">{item.parentKode}</span>
                    <div class="text-xs text-muted">{item.parentNama}</div>
                  {:else}
                    <span class="text-xs text-muted">(root)</span>
                  {/if}
                </td>
                <td class="text-center">
                  {#if item.satuan}<span class="badge badge--outline badge--sm">{item.satuan}</span>{:else}<span class="text-xs text-muted">-</span>{/if}
                </td>
                <td class="text-center">
                  <span class="badge badge--{item.aktif ? 'success' : 'neutral'} badge--dot badge--sm">
                    {item.aktif ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                {#if canAdd}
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
                {/if}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      {#if kodPager.loading && kodPager.items.length === 0}
        {#each Array(5) as _, i (i)}
          <div class="skeleton mb-8" style="height:34px"></div>
        {/each}
      {:else if !kodPager.loading && kodPager.items.length === 0 && !kodPager.error}
        <div class="empty">
          <div class="empty__title">{kodFilterAktif ? 'Tidak ada kodefikasi yang cocok dengan filter' : 'Belum ada kodefikasi barang'}</div>
          {#if kodFilterAktif}
            <button class="btn" onclick={resetFilterKod}>Reset filter</button>
          {:else if canAdd}
            <button class="btn btn--primary" onclick={openCreate}>Tambah kodefikasi</button>
          {/if}
        </div>
      {/if}
      {#if kodPager.total > 0}
        <Pagination
          page={kodPager.page}
          size={kodPager.size}
          total={kodPager.total}
          onchange={(n) => kodPager.setPage(n)}
          onsize={(n) => kodPager.setSize(n)}
        />
      {/if}
    </div>
  {/if}
</div>

<Modal
  open={addOpen}
  title="{kodefikasiEdit ? 'Ubah' : 'Tambah'} {addLabel}"
  subtitle={kodefikasiEdit ? 'Perbarui data referensi.' : 'Isi data referensi yang akan ditambahkan.'}
  onclose={closeCreate}
>
  <form id="master-data-create" class="master-form" onsubmit={submitCreate}>
    {#if tab === 'lokasi'}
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
        <label class="field__label" for="master-location-unit">Kuasa / sub kuasa pengguna</label>
        <select id="master-location-unit" class="select" value={locationDraft.unitId ?? ''} onchange={(e) => (locationDraft.unitId = e.currentTarget.value || undefined)}>
          <option value="">Langsung di bawah SKPD</option>
          {#each unitLokasi as u (u.id)}<option value={u.id}>{u.kode} · {u.nama}</option>{/each}
        </select>
        <span class="field__hint">Menentukan kode lokasi pada kode register. Unit dikelola di tab Organisasi.</span>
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
        <label class="field__label" for="master-funding-type">Cara perolehan <span class="req">*</span></label>
        <select id="master-funding-type" class="select" bind:value={fundingDraft.jenis}>
          {#each Object.entries(CARA_PEROLEHAN_LABEL) as [value, label] (value)}
            <option {value}>{label}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="master-funding-year">Tahun anggaran <span class="req">*</span></label>
        <input id="master-funding-year" class="input" type="number" min="2000" max="2100" step="1" bind:value={fundingDraft.tahun} required />
      </div>
      {#if berpagu(fundingDraft.jenis)}
        <div class="field">
          <label class="field__label" for="master-funding-budget">Pagu (rupiah) <span class="req">*</span></label>
          <CurrencyInput id="master-funding-budget" bind:value={fundingDraft.pagu} required />
        </div>
      {/if}
      <p class="field__hint span-2">
        {berpagu(fundingDraft.jenis) ? '' : 'Sumber ini tidak dianggarkan, jadi tidak memakai pagu. '}Realisasi dihitung otomatis dari aset yang dicatat.
      </p>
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
        <select
          id="kodefikasi-level"
          class="select"
          value={kodefikasiDraft.level}
          required
          disabled={!!kodefikasiEdit}
          onchange={(e) => { kodefikasiDraft.level = e.currentTarget.value as KodefikasiLevel; kodefikasiDraft.parentId = null; indukQ = '' }}
        >
          {#each KODEFIKASI_LEVEL_ORDER as level (level)}
            <option value={level}>{KODEFIKASI_LEVEL_LABEL[level as KodefikasiLevel]}</option>
          {/each}
        </select>
      </div>
      <div class="field">
        <label class="field__label" for="kodefikasi-parent">
          Induk {#if levelInduk}<span class="req">*</span>{/if}
        </label>
        {#if levelInduk}
          <input
            class="input mb-4"
            aria-label="Cari induk menurut kode atau nama"
            placeholder="Cari induk (kode atau nama)…"
            bind:value={indukQ}
            autocomplete="off"
          />
          <select
            id="kodefikasi-parent"
            class="select"
            required
            value={kodefikasiDraft.parentId ?? ''}
            onchange={(e) => (kodefikasiDraft.parentId = e.currentTarget.value || null)}
          >
            <option value="" disabled>Pilih induk ({KODEFIKASI_LEVEL_LABEL[levelInduk]})</option>
            {#each opsiInduk as parent (parent.id)}
              {#if parent.id !== kodefikasiEdit?.id}
                <option value={parent.id}>{parent.kode} · {parent.nama}</option>
              {/if}
            {/each}
          </select>
          <span class="field__hint">
            Induk bertingkat {KODEFIKASI_LEVEL_LABEL[levelInduk]}. {opsiInduk.length >= 50 ? 'Menampilkan 50 teratas, persempit dengan pencarian.' : `${opsiInduk.length} induk ditemukan.`}
          </span>
        {:else}
          <select id="kodefikasi-parent" class="select" disabled>
            <option>Tidak ada (level Akun adalah akar)</option>
          </select>
        {/if}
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
    Penambahan dan impor SKPD, lokasi, sumber dana, dan kodefikasi barang tersedia untuk Admin BMD dan Super Admin.
  </span>
</div>

<style>
  .kod-filter { flex: 1; justify-content: flex-end; min-width: 0; }
  .kod-filter__cari { flex: 1 1 220px; max-width: 300px; }
  .kod-filter__pilih { flex: 0 1 180px; min-height: 36px; }
  .is-memuat { opacity: 0.55; transition: opacity 150ms; }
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

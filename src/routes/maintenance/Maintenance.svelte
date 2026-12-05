<script lang="ts">
  import { onMount } from 'svelte'
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import type { Maintenance, Asset, KomptabilitasConfig } from '$lib/types'
  import { DEFAULT_KOMPTABILITAS_CONFIG } from '$lib/utils/komptabilitas'
  import { hitungTambahanUmur } from '$lib/pemeliharaan'
  import { formatRupiah, formatDate, formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import WorkflowActionBar from '$lib/components/WorkflowActionBar.svelte'
  import Modal from '$lib/components/Modal.svelte'
  import { toast } from '$lib/stores/toast.svelte'

  const pager = createPager<Maintenance>((query) => api.maintenance.list(query), { sort: 'dibuatPada,desc' })

  let q = $state('')
  let qDebounced = $state('')
  let status = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  let assetList = $state<Asset[]>([])
  let komptabilitasConfig = $state<KomptabilitasConfig>(DEFAULT_KOMPTABILITAS_CONFIG)

  let addOpen = $state(false)
  let saving = $state(false)
  let createError = $state('')

  const JENIS: Record<Maintenance['jenis'], string> = {
    BERKALA: 'Pemeliharaan Berkala',
    PERBAIKAN: 'Perbaikan',
    REHABILITASI: 'Rehabilitasi',
  }

  const columns: Column[] = [
    { key: 'nomor', label: 'Nomor', sortable: true },
    { key: 'asetNama', label: 'Aset' },
    { key: 'jenis', label: 'Jenis' },
    { key: 'pelaksana', label: 'Pelaksana' },
    { key: 'biaya', label: 'Biaya', align: 'right', sortable: true },
    { key: 'tanggalMulai', label: 'Jadwal', sortable: true },
    { key: 'workflowStatus', label: 'Status Alur Kerja' },
  ]

  $effect(() => {
    void pager.load({ q: qDebounced, workflowStatus: status })
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const muatAset = async () => {
    try {
      const [assets, config] = await Promise.all([
        api.assets.list({ size: 500 }),
        api.master.komptabilitas(),
      ])
      assetList = assets.content ?? assets
      komptabilitasConfig = config
    } catch {
      assetList = []
      komptabilitasConfig = DEFAULT_KOMPTABILITAS_CONFIG
    }
  }

  onMount(muatAset)

  const reload = () => pager.load({ q: qDebounced, workflowStatus: status })

  const filteredAssets = $derived(
    assetList.filter((a) =>
      !qDebounced || `${a.nama} ${a.kodeRegister}`.toLowerCase().includes(qDebounced.toLowerCase()),
    ),
  )

  let pilihAsetId = $state('')
  let isiBiaya = $state(0)
  const asetDipilih = $derived(assetList.find((a) => a.id === pilihAsetId))
  const perkiraan = $derived(
    asetDipilih ? hitungTambahanUmur(asetDipilih, Number(isiBiaya), komptabilitasConfig.pemeliharaanMatriks) : null,
  )

  const openAdd = () => {
    createError = ''
    addOpen = true
  }

  const closeAdd = () => {
    if (saving) return
    addOpen = false
  }

  const submitAdd = async (event: SubmitEvent) => {
    event.preventDefault()
    if (saving) return
    createError = ''

    const formEl = event.target as HTMLFormElement
    const formData = new FormData(formEl)
    const asetId = formData.get('asetId') as string
    const jenis = formData.get('jenis') as Maintenance['jenis']
    const pelaksana = formData.get('pelaksana') as string
    const biaya = Number(formData.get('biaya'))
    const tanggalMulai = formData.get('tanggalMulai') as string

    if (!asetId) {
      createError = 'Aset wajib dipilih.'
      return
    }
    if (!jenis || !pelaksana || !biaya || !tanggalMulai) {
      createError = 'Semua field wajib diisi.'
      return
    }

    const asset = assetList.find((a) => a.id === asetId)
    if (!asset) {
      createError = 'Aset yang dipilih tidak ditemukan.'
      return
    }

    saving = true
    try {
      const created = await api.maintenance.create({
        nomor: `PMLH/${Date.now().toString().slice(-6)}`,
        asetId,
        asetNama: asset.nama,
        kodeRegister: asset.kodeRegister,
        skpdNama: asset.skpdNama,
        jenis,
        pelaksana: pelaksana.trim(),
        biaya,
        tanggalMulai,
        kondisiSetelah: asset.kondisi,
        status: 'DIRENCANAKAN',
        workflowStatus: 'DRAFT',
      })
      toast.success('Pekerjaan pemeliharaan tersimpan sebagai draft.')
      // closeAdd() menolak menutup selama saving masih true.
      addOpen = false
      pilihAsetId = ''
      isiBiaya = 0
      pager.setPage(0)
      await reload()
    } catch (err) {
      createError = (err as { messageForUser?: string }).messageForUser ?? 'Gagal membuat pemeliharaan.'
    } finally {
      saving = false
    }
  }
</script>

<PageHeader
  title="Pemeliharaan Aset"
  subtitle="Rencana dan realisasi pemeliharaan, perbaikan, serta rehabilitasi BMD"
  icon="wrench"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pemeliharaan' }]}
>
  <span class="badge badge--brand">{formatNumber(pager.total)} pekerjaan</span>
  <button class="btn btn--primary btn--sm" onclick={openAdd}>
    <Icon name="plus" size={15} /> Tambah Pemeliharaan
  </button>
</PageHeader>

<div class="permendagri-note mb-16">
  <Icon name="shield" size={16} />
  <span>
    Pemeliharaan BMD dilakukan agar aset tetap dalam kondisi siap pakai. Saat pekerjaan selesai,
    biaya menambah nilai aset dan masa manfaat bertambah sesuai matriks golongan KIB di Pengaturan.
  </span>
</div>

<div class="card">
  <div class="card__body" style="padding:14px 16px;border-bottom:1px solid var(--border)">
    <div class="row gap-8 row--wrap">
      <div class="input-group grow" style="max-width:340px">
        <Icon name="search" />
        <input class="input" placeholder="Cari nomor, aset, atau pelaksana…" aria-label="Cari nomor, aset, atau pelaksana" bind:value={q} oninput={onSearch} />
      </div>
      <select aria-label="Saring status" class="select" style="width:190px" value={status} onchange={(e) => (status = e.currentTarget.value)}>
        <option value="">Semua status</option>
        <option value="DRAFT">Draft</option>
        <option value="DIAJUKAN">Diajukan</option>
        <option value="DIVERIFIKASI">Diverifikasi</option>
        <option value="DISETUJUI">Disetujui</option>
        <option value="DITOLAK">Ditolak</option>
        <option value="SELESAI">Selesai</option>
      </select>
      <button class="btn btn--ghost btn--sm" disabled={!q && !status} onclick={() => { q = ''; qDebounced = ''; status = '' }}>
        <Icon name="refresh" size={14} /> Reset
      </button>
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
    emptyTitle="Belum ada pekerjaan pemeliharaan"
    emptyDescription="Jadwal pemeliharaan aset akan tampil di sini."
  >
    {#snippet row(item: Maintenance)}
      <tr>
        <td class="primary mono">{item.nomor}</td>
        <td>
          <div class="truncate" style="max-width:230px">{item.asetNama}</div>
          <div class="text-xs text-muted mono">{item.kodeRegister}</div>
        </td>
        <td><span class="badge badge--outline badge--sm">{JENIS[item.jenis]}</span></td>
        <td><div class="truncate" style="max-width:170px">{item.pelaksana}</div></td>
        <td class="text-right nowrap primary">{formatRupiah(item.biaya)}</td>
        <td class="nowrap text-sm">
          {formatDate(item.tanggalMulai)}
          {#if item.tanggalSelesai}
            <div class="text-xs text-muted">s.d. {formatDate(item.tanggalSelesai)}</div>
          {/if}
        </td>
        <td><StatusBadge status={item.workflowStatus} size="sm" /></td>
        <td>
          <div class="cell-actions" style="align-items:center">
            <WorkflowActionBar
              module="PEMELIHARAAN"
              id={item.id}
              nomor={item.nomor}
              status={item.workflowStatus}
              skpdNama={item.skpdNama}
              onupdated={() => {
                void muatAset()
                pager.load({ q: qDebounced, workflowStatus: status })
              }}
            />
            <a class="btn btn--ghost btn--icon btn--sm" href={`#/alur-kerja/PEMELIHARAAN/${item.id}`} title="Buka detail alur kerja">
              <Icon name="eye" size={15} />
            </a>
          </div>
        </td>
      </tr>
    {/snippet}
  </DataTable>

  <Pagination page={pager.page} size={pager.size} total={pager.total} onchange={(p) => pager.setPage(p)} onsize={(s) => pager.setSize(s)} />
</div>

<Modal open={addOpen} title="Tambah Pemeliharaan Aset" subtitle="Pilih aset dan jadwalkan pekerjaan pemeliharaan." onclose={closeAdd}>
  <form id="mnt-form" onsubmit={submitAdd} class="form-grid">
    <div class="field span-2">
      <label class="field__label" for="mnt-aset">Aset <span class="req">*</span></label>
      <div class="combobox">
        <input
          id="mnt-aset"
          class="input combobox__input"
          placeholder="Cari kode register atau nama aset…"
          list="mnt-aset-list"
          name="asetId" bind:value={pilihAsetId}
          required
        />
        <datalist id="mnt-aset-list">
          {#each filteredAssets as a (a.id)}
            <option value={a.id}>{a.kodeRegister} · {a.nama}</option>
          {/each}
        </datalist>
        <span class="field__hint">Pilih aset dari daftar inventaris BMD.</span>
      </div>
    </div>
    <div class="field">
      <label class="field__label" for="mnt-jenis">Jenis Pemeliharaan <span class="req">*</span></label>
      <select id="mnt-jenis" class="select" name="jenis" required>
        {#each Object.entries(JENIS) as [value, label] (value)}
          <option value={value}>{label}</option>
        {/each}
      </select>
    </div>
    <div class="field">
      <label class="field__label" for="mnt-pelaksana">Pelaksana <span class="req">*</span></label>
      <input id="mnt-pelaksana" class="input" name="pelaksana" required placeholder="mis. Teknisi Internal" />
    </div>
    <div class="field">
      <label class="field__label" for="mnt-biaya">Biaya (Rp) <span class="req">*</span></label>
      <input id="mnt-biaya" type="number" min="0" class="input" name="biaya" required bind:value={isiBiaya} />
    </div>
    <div class="field">
      <label class="field__label" for="mnt-tanggal">Tanggal Mulai <span class="req">*</span></label>
      <input id="mnt-tanggal" type="date" class="input" name="tanggalMulai" required />
    </div>
    <div class="field span-2" style="grid-column: 1 / -1">
      <span class="field__hint" aria-live="polite">
        {#if asetDipilih && perkiraan && Number(isiBiaya) > 0}
          Saat selesai: nilai aset bertambah {formatRupiah(Number(isiBiaya))}.
          {#if asetDipilih.kib === 'A'}
            Tanah tidak mendapat tambahan masa manfaat.
          {:else}
            Biaya {formatNumber(Math.round(perkiraan.persen * 10) / 10)}% dari nilai aset, masa manfaat bertambah
            {perkiraan.tambahTahun} tahun{perkiraan.melebihi ? ' (batas maksimal)' : ''}.
          {/if}
        {:else}
          Pilih aset dan isi biaya untuk melihat perkiraan tambahan masa manfaat.
        {/if}
      </span>
    </div>
    {#if createError}
      <div class="note note--danger" style="grid-column: 1 / -1" role="alert">
        <Icon name="alert" /><span>{createError}</span>
      </div>
    {/if}
  </form>
  {#snippet footer()}
    <button class="btn" onclick={closeAdd} disabled={saving}>Batal</button>
    <button class="btn btn--primary" type="submit" form="mnt-form" disabled={saving}>
      <Icon name="check" size={15} /> {saving ? 'Menyimpan…' : 'Simpan Draft'}
    </button>
  {/snippet}
</Modal>

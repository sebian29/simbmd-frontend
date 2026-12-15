<script lang="ts">
  import { api } from '$lib/api'
  import { createPager } from '$lib/utils/pager.svelte'
  import type { OpnameSession, RoomInventory } from '$lib/types'
  import { formatRupiah, formatRupiahCompact, formatDate, formatNumber, formatPercent, formatRelative } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DataTable from '$lib/components/DataTable.svelte'
  import type { Column } from '$lib/components/table'
  import Pagination from '$lib/components/Pagination.svelte'
  import StatusBadge from '$lib/components/StatusBadge.svelte'
  import Icon from '$lib/components/Icon.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { toast } from '$lib/stores/toast.svelte'
  import { bolehKelolaOpname, persenOpname, terikatSkpd } from '$lib/opname'
  import KirDetail from './KirDetail.svelte'
  import OpnameDetail from './OpnameDetail.svelte'
  import OpnameBuat from './OpnameBuat.svelte'

  let tab = $state<'kir' | 'opname'>('kir')
  let kirId = $state<string | null>(null)
  let opnameId = $state<string | null>(null)
  let buatOpen = $state(false)

  const bisaBuat = $derived(bolehKelolaOpname(auth.user?.role))
  const muatUlang = () => {
    void roomPager.load({ q: qDebounced })
    void opnamePager.load({ q: qDebounced })
  }
  const opnameDibuat = (sesi: { id: string }) => {
    buatOpen = false
    toast.success('Sesi opname dibuat.')
    muatUlang()
    tab = 'opname'
    opnameId = sesi.id
  }

  const roomPager = createPager<RoomInventory>((query) => api.inventory.rooms(query), { sort: 'terakhirOpname,desc' })
  const opnamePager = createPager<OpnameSession>((query) => api.inventory.opname(query), { sort: 'deadline,asc' })

  let q = $state('')
  let qDebounced = $state('')
  let searchTimer: ReturnType<typeof setTimeout> | undefined

  const roomColumns: Column[] = [
    { key: 'skpdNama', label: 'SKPD' },
    { key: 'ruangan', label: 'Lokasi dan Ruangan', sortable: true },
    { key: 'penanggungJawab', label: 'Penanggung Jawab' },
    { key: 'jumlahItem', label: 'Jumlah Item', align: 'right', sortable: true },
    { key: 'nilai', label: 'Nilai Aset', align: 'right', sortable: true },
    { key: 'terakhirOpname', label: 'Opname Terakhir' },
    { key: 'status', label: 'Status' },
    { key: 'aksi', label: '', align: 'right' },
  ]

  const opnameColumns: Column[] = [
    { key: 'skpdNama', label: 'SKPD' },
    { key: 'periode', label: 'Periode' },
    { key: 'progres', label: 'Progres Pemeriksaan', width: '190px' },
    { key: 'selisihNilai', label: 'Selisih Nilai', align: 'right' },
    { key: 'deadline', label: 'Tenggat' },
    { key: 'status', label: 'Status' },
    { key: 'aksi', label: '', align: 'right' },
  ]

  $effect(() => {
    void roomPager.load({ q: qDebounced })
  })

  $effect(() => {
    void opnamePager.load({ q: qDebounced })
  })

  const onSearch = () => {
    clearTimeout(searchTimer)
    searchTimer = setTimeout(() => (qDebounced = q), 300)
  }

  const totalRuangan = $derived(roomPager.total)
  const totalItem = $derived(roomPager.items.reduce((sum, item) => sum + item.jumlahItem, 0))
  const nilaiRuangan = $derived(roomPager.items.reduce((sum, item) => sum + item.nilai, 0))
  const sesiBerjalan = $derived(opnamePager.items.filter((item) => item.status === 'BERJALAN'))
  const progresOpname = $derived(
    persenOpname({
      sudahDicek: sesiBerjalan.reduce((sum, item) => sum + item.sudahDicek, 0),
      totalAset: sesiBerjalan.reduce((sum, item) => sum + item.totalAset, 0),
    }),
  )
</script>

<PageHeader
  title="Penatausahaan"
  subtitle="Kartu Inventaris Ruangan (KIR) dan pelaksanaan opname fisik BMD"
  icon="archive"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Penatausahaan' }]}
>
  <button class="btn btn--sm" onclick={muatUlang}>
    <Icon name="refresh" size={15} /> Muat ulang
  </button>
  {#if bisaBuat}
    <button class="btn btn--sm btn--primary" onclick={() => (buatOpen = true)}>
      <Icon name="plus" size={15} /> Buat sesi opname
    </button>
  {/if}
</PageHeader>

{#if kirId}
  <KirDetail id={kirId} onback={() => (kirId = null)} />
{:else if opnameId}
  <OpnameDetail id={opnameId} onback={() => (opnameId = null)} onberubah={muatUlang} />
{:else}
<div class="stat-grid mb-16">
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Ruangan Terdaftar</div>
        <div class="stat__value">{formatNumber(totalRuangan)}</div>
      </div>
      <div class="stat__icon"><Icon name="grid" /></div>
    </div>
    <div class="stat__meta">Kartu inventaris aktif</div>
  </div>
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Item pada Halaman Ini</div>
        <div class="stat__value">{formatNumber(totalItem)}</div>
      </div>
      <div class="stat__icon stat__icon--info"><Icon name="box" /></div>
    </div>
    <div class="stat__meta">Nilai {formatRupiahCompact(nilaiRuangan)}</div>
  </div>
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Progres Opname</div>
        <div class="stat__value">{formatPercent(progresOpname)}</div>
      </div>
      <div class="stat__icon stat__icon--success"><Icon name="checkCircle" /></div>
    </div>
    <div class="stat__meta">{sesiBerjalan.length} sesi berjalan</div>
  </div>
  <div class="stat">
    <div class="stat__top">
      <div>
        <div class="stat__label">Sesi Opname</div>
        <div class="stat__value">{formatNumber(opnamePager.total)}</div>
      </div>
      <div class="stat__icon stat__icon--warning"><Icon name="clock" /></div>
    </div>
    <div class="stat__meta">{opnamePager.items.filter((i) => i.status === 'SELESAI').length} selesai pada halaman ini</div>
  </div>
</div>

<div class="card">
  <div class="card__body" style="padding:12px 16px;border-bottom:1px solid var(--border)">
    <div class="row row--between gap-8 row--wrap">
      <div class="tabs" style="border:0;padding:0">
        <button class="tab" class:is-active={tab === 'kir'} aria-pressed={tab === 'kir'} onclick={() => (tab = 'kir')}>
          <Icon name="grid" size={15} /> Kartu Inventaris Ruangan
        </button>
        <button class="tab" class:is-active={tab === 'opname'} aria-pressed={tab === 'opname'} onclick={() => (tab = 'opname')}>
          <Icon name="clipboard" size={15} /> Opname Fisik
        </button>
      </div>
      <div class="input-group" style="max-width:300px">
        <Icon name="search" />
        <input class="input" placeholder="Cari SKPD atau ruangan…" aria-label="Cari SKPD atau ruangan" bind:value={q} oninput={onSearch} />
      </div>
    </div>
  </div>

  {#if (tab === 'kir' ? roomPager : opnamePager).error}
    <div class="note note--danger" style="margin:14px 16px" role="alert">
      <Icon name="alert" /><div class="grow">{(tab === 'kir' ? roomPager : opnamePager).error}</div>
      <button class="btn btn--sm" onclick={() => (tab === 'kir' ? roomPager : opnamePager).load({ q: qDebounced })}>Coba lagi</button>
    </div>
  {/if}

  {#if tab === 'kir'}
    <DataTable
      columns={roomColumns}
      rows={roomPager.items}
      loading={roomPager.loading}
      rowKey={(item) => item.id}
      sort={roomPager.sort}
      onsort={(key) => roomPager.toggleSort(key)}
      emptyTitle="Belum ada kartu inventaris"
      emptyDescription="KIR dibuat per ruangan oleh pengurus barang masing-masing SKPD."
    >
      {#snippet row(item: RoomInventory)}
        <tr>
          <td><div class="truncate" style="max-width:210px">{item.skpdNama}</div></td>
          <td><div class="primary">{item.ruangan}</div><div class="text-xs text-muted">{item.lokasiNama}</div></td>
          <td><div class="truncate" style="max-width:180px">{item.penanggungJawab}</div></td>
          <td class="text-right">{formatNumber(item.jumlahItem)}</td>
          <td class="text-right nowrap">{formatRupiah(item.nilai)}</td>
          <td class="text-sm nowrap">{item.terakhirOpname ? formatRelative(item.terakhirOpname) : 'Belum pernah'}</td>
          <td><StatusBadge status={item.status} size="sm" /></td>
          <td class="text-right"><button class="btn btn--sm" onclick={() => (kirId = item.id)}>Buka KIR</button></td>
        </tr>
      {/snippet}
    </DataTable>
    <Pagination page={roomPager.page} size={roomPager.size} total={roomPager.total} onchange={(p) => roomPager.setPage(p)} onsize={(s) => roomPager.setSize(s)} />
  {:else}
    <DataTable
      columns={opnameColumns}
      rows={opnamePager.items}
      loading={opnamePager.loading}
      rowKey={(item) => item.id}
      sort={opnamePager.sort}
      onsort={(key) => opnamePager.toggleSort(key)}
      emptyTitle="Belum ada sesi opname"
      emptyDescription="Sesi opname fisik dibuat per periode dan SKPD, lalu barangnya diperiksa satu per satu."
    >
      {#snippet row(item: OpnameSession)}
        {@const pct = Math.round((item.sudahDicek / Math.max(1, item.totalAset)) * 100)}
        <tr>
          <td><div class="truncate" style="max-width:210px">{item.skpdNama}</div></td>
          <td class="text-sm">{item.periode}<div class="text-xs text-muted">{item.ruangan ?? 'Seluruh SKPD'}</div></td>
          <td>
            <div class="row gap-8">
              <div class="progress progress--sm grow" style="min-width:80px">
                <div
                  class="progress__bar"
                  class:progress__bar--success={pct === 100}
                  style="width:{pct}%"
                ></div>
              </div>
              <span class="text-xs nowrap">{item.sudahDicek}/{item.totalAset}</span>
            </div>
            <div class="text-xs text-muted">
              Ditemukan {item.ditemukan} · tidak ditemukan {item.tidakDitemukan}
            </div>
          </td>
          <td class="text-right nowrap" style:color={item.selisihNilai < 0 ? 'var(--danger)' : 'var(--success)'}>
            {formatRupiah(item.selisihNilai)}
          </td>
          <td class="text-sm nowrap">{formatDate(item.deadline)}</td>
          <td><StatusBadge status={item.status} size="sm" /></td>
          <td class="text-right">
            <button class="btn btn--sm" onclick={() => (opnameId = item.id)}>
              {item.status === 'BERJALAN' && bisaBuat && !terikatSkpd(auth.user?.role) ? 'Periksa' : 'Buka'}
            </button>
          </td>
        </tr>
      {/snippet}
    </DataTable>
    <Pagination page={opnamePager.page} size={opnamePager.size} total={opnamePager.total} onchange={(p) => opnamePager.setPage(p)} onsize={(s) => opnamePager.setSize(s)} />
  {/if}
</div>

{/if}

<div class="permendagri-note mt-16">
  <Icon name="shield" size={16} />
  <span>
    Penatausahaan BMD meliputi pembukuan, inventarisasi, dan pelaporan. Pengurus barang wajib
    menyelenggarakan Kartu Inventaris Barang/Ruangan dan melakukan opname fisik minimal sekali setahun.
  </span>
</div>

<OpnameBuat open={buatOpen} onclose={() => (buatOpen = false)} ondibuat={opnameDibuat} />

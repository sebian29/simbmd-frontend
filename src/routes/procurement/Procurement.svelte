<script lang="ts">
  import { api } from '$lib/api'
  import type { Procurement } from '$lib/types'
  import { formatRupiah, formatDate, formatNumber, formatPercent } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DaftarAlurKerja from '$lib/components/DaftarAlurKerja.svelte'
  import type { Column } from '$lib/components/table'
  import Icon from '$lib/components/Icon.svelte'
  import PengadaanForm from '$lib/components/PengadaanForm.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { allowedActions } from '$lib/workflow'

  const METODE: Record<Procurement['metode'], string> = {
    PENUNJUKAN_LANGSUNG: 'Penunjukan Langsung',
    PENGADAAN_LANGSUNG: 'Pengadaan Langsung',
    TENDER: 'Tender',
    E_PURCHASING: 'E-Purchasing',
    SWAKELOLA: 'Swakelola',
  }

  const kolom: Column[] = [
    { key: 'nomor', label: 'Paket', sortable: true },
    { key: 'penyedia', label: 'Penyedia' },
    { key: 'nilaiKontrak', label: 'Nilai Kontrak', align: 'right', sortable: true },
    { key: 'mulai', label: 'Jadwal dan Progres', width: '210px', sortable: true },
  ]

  const hariIni = new Date().toISOString().slice(0, 10)
  const terlambat = (p: Procurement) => p.progres < 100 && p.workflowStatus !== 'DITOLAK' && p.selesai.slice(0, 10) < hariIni

  let addOpen = $state(false)
  let versi = $state(0)
  const bolehTambah = $derived(
    allowedActions(auth.user?.role, { module: 'PENGADAAN', status: 'DRAFT', recordSkpd: auth.user?.skpdNama, userSkpd: auth.user?.skpdNama }).includes('AJUKAN'),
  )
  const tersimpan = () => {
    addOpen = false
    versi++
  }
</script>

<PageHeader
  title="Pengadaan Barang"
  subtitle="Paket pengadaan BMD, penyedia, dan progres kontraknya"
  icon="cart"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pengadaan' }]}
>
  {#if bolehTambah}
    <button class="btn btn--primary btn--sm" onclick={() => (addOpen = true)}>
      <Icon name="plus" size={15} /> Tambah Pengadaan
    </button>
  {/if}
</PageHeader>

<DaftarAlurKerja
  module="PENGADAAN"
  daftar={(query) => api.procurement.list(query)}
  ringkasan={(query) => api.procurement.ringkasan(query)}
  urutan="mulai,desc"
  {kolom}
  {versi}
  cariLabel="Cari nomor, paket, penyedia, atau SKPD"
  jenisLabel="Semua metode"
  jenisOpsi={METODE}
  perhatianLabel="Lewat jadwal"
  metrik={(r) => [
    { label: 'Nilai kontrak', nilai: formatRupiah(r.nilai), keterangan: 'Tidak termasuk yang ditolak' },
    { label: 'Rata-rata progres', nilai: formatPercent(r.tambahan), keterangan: 'Paket yang sedang berjalan' },
  ]}
  emptyTitle="Belum ada paket pengadaan"
  emptyDescription="Gunakan Tambah Pengadaan untuk membuat paket dari RKBMD yang disetujui."
>
  {#snippet sel(item: Procurement)}
    <td data-label="Paket">
      <a class="judul" href={`#/alur-kerja/PENGADAAN/${item.id}`}>{item.paket}</a>
      <span class="sub"><span class="mono">{item.nomor}</span> · {item.skpdNama}</span>
      {#if item.rkbmdNomor}<span class="sub">{formatNumber(item.jumlah)} {item.satuan} · <span class="mono">{item.rkbmdNomor}</span></span>{/if}
    </td>
    <td data-label="Penyedia">
      {item.penyedia}
      <span class="sub">{METODE[item.metode]}</span>
    </td>
    <td data-label="Nilai kontrak" class="text-right nowrap primary">{formatRupiah(item.nilaiKontrak)}</td>
    <td data-label="Jadwal dan progres">
      <div class="row gap-8">
        <div class="progress progress--sm grow" role="progressbar" aria-label="Progres kontrak" aria-valuenow={item.progres} aria-valuemin="0" aria-valuemax="100">
          <div class="progress__bar" class:progress__bar--success={item.progres >= 100} class:progress__bar--warning={terlambat(item)} style="width:{item.progres}%"></div>
        </div>
        <span class="text-xs nowrap">{formatNumber(item.progres)}%</span>
      </div>
      <span class="sub">{formatDate(item.mulai)} s.d. {formatDate(item.selesai)}</span>
      {#if terlambat(item)}<span class="sub sub--peringatan">Lewat jadwal</span>{/if}
    </td>
  {/snippet}
</DaftarAlurKerja>

{#if addOpen}
  <PengadaanForm onclose={() => (addOpen = false)} onsaved={tersimpan} />
{/if}

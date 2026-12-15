<script lang="ts">
  import { registerRingkas } from '$lib/kode-register'
  import { api } from '$lib/api'
  import type { Maintenance } from '$lib/types'
  import { formatRupiah, formatDate } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DaftarAlurKerja from '$lib/components/DaftarAlurKerja.svelte'
  import type { Column } from '$lib/components/table'
  import Icon from '$lib/components/Icon.svelte'
  import PemeliharaanForm from '$lib/components/PemeliharaanForm.svelte'

  const JENIS: Record<Maintenance['jenis'], string> = {
    BERKALA: 'Pemeliharaan Berkala',
    PERBAIKAN: 'Perbaikan',
    REHABILITASI: 'Rehabilitasi',
  }

  const kolom: Column[] = [
    { key: 'nomor', label: 'Barang', sortable: true },
    { key: 'pelaksana', label: 'Pekerjaan' },
    { key: 'biaya', label: 'Biaya', align: 'right', sortable: true },
    { key: 'tanggalMulai', label: 'Jadwal', sortable: true },
  ]

  const hariIni = new Date().toISOString().slice(0, 10)
  const terlambat = (m: Maintenance) =>
    !!m.tanggalSelesai && m.tanggalSelesai.slice(0, 10) < hariIni && m.workflowStatus !== 'SELESAI' && m.workflowStatus !== 'DITOLAK'

  let addOpen = $state(false)
  let versi = $state(0)

  const tersimpan = () => {
    addOpen = false
    versi++
  }
</script>

<PageHeader
  title="Pemeliharaan Aset"
  subtitle="Biaya pekerjaan yang selesai menambah nilai dan masa manfaat barang sesuai matriks KIB"
  icon="wrench"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pemeliharaan' }]}
>
  <button class="btn btn--primary btn--sm" onclick={() => (addOpen = true)}>
    <Icon name="plus" size={15} /> Tambah Pemeliharaan
  </button>
</PageHeader>

<DaftarAlurKerja
  module="PEMELIHARAAN"
  daftar={(query) => api.maintenance.list(query)}
  ringkasan={(query) => api.maintenance.ringkasan(query)}
  urutan="dibuatPada,desc"
  {kolom}
  {versi}
  cariLabel="Cari nomor, barang, pelaksana, atau SKPD"
  jenisLabel="Semua jenis pekerjaan"
  jenisOpsi={JENIS}
  perhatianLabel="Lewat jadwal"
  metrik={(r) => [
    { label: 'Biaya diusulkan', nilai: formatRupiah(r.nilai), keterangan: 'Tidak termasuk yang ditolak' },
    { label: 'Biaya selesai', nilai: formatRupiah(r.tambahan), keterangan: 'Sudah menambah nilai aset' },
  ]}
  emptyTitle="Belum ada pekerjaan pemeliharaan"
  emptyDescription="Gunakan tombol Tambah Pemeliharaan untuk mencatat pekerjaan pertama."
>
  {#snippet sel(item: Maintenance)}
    <td data-label="Barang">
      <a class="judul" href={`#/alur-kerja/PEMELIHARAAN/${item.id}`}>{item.asetNama}</a>
      <span class="sub mono" title={item.kodeRegister}>{registerRingkas(item.kodeRegister)}</span>
      <span class="sub">{item.skpdNama}</span>
    </td>
    <td data-label="Pekerjaan">
      {JENIS[item.jenis]}
      <span class="sub">{item.pelaksana}</span>
      <span class="sub mono">{item.nomor}</span>
    </td>
    <td data-label="Biaya" class="text-right nowrap primary">{formatRupiah(item.biaya)}</td>
    <td data-label="Jadwal" class="nowrap">
      {formatDate(item.tanggalMulai)}
      {#if item.tanggalSelesai}<span class="sub">s.d. {formatDate(item.tanggalSelesai)}</span>{/if}
      {#if terlambat(item)}<span class="sub sub--peringatan">Lewat jadwal</span>{/if}
    </td>
  {/snippet}
</DaftarAlurKerja>

<script lang="ts">
  import { api } from '$lib/api'
  import type { Utilization } from '$lib/types'
  import { formatRupiah, formatDate, formatNumber } from '$lib/utils/format'
  import PageHeader from '$lib/components/PageHeader.svelte'
  import DaftarAlurKerja from '$lib/components/DaftarAlurKerja.svelte'
  import type { Column } from '$lib/components/table'
  import Icon from '$lib/components/Icon.svelte'
  import PemanfaatanForm from '$lib/components/PemanfaatanForm.svelte'
  import { auth } from '$lib/stores/auth.svelte'
  import { allowedActions } from '$lib/workflow'

  const BENTUK: Record<Utilization['bentuk'], string> = {
    SEWA: 'Sewa',
    PINJAM_PAKAI: 'Pinjam Pakai',
    KSP: 'Kerja Sama Pemanfaatan',
    BOT: 'Bangun Guna Serah (BOT)',
    KSPI: 'Kerja Sama Penyediaan Infrastruktur',
    KERJA_SAMA_PEMANFAATAN: 'Kerja Sama Pemanfaatan',
  }

  const kolom: Column[] = [
    { key: 'nomor', label: 'Objek', sortable: true },
    { key: 'mitra', label: 'Mitra' },
    { key: 'nilai', label: 'Nilai Perjanjian', align: 'right', sortable: true },
    { key: 'periodeSelesai', label: 'Masa Berlaku', sortable: true },
  ]

  const sisaHari = (iso: string) => Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000)
  const segeraBerakhir = (u: Utilization) => u.status === 'BERJALAN' && sisaHari(u.periodeSelesai) >= 0 && sisaHari(u.periodeSelesai) <= 90

  let addOpen = $state(false)
  let versi = $state(0)
  const bolehTambah = $derived(
    allowedActions(auth.user?.role, { module: 'PEMANFAATAN', status: 'DRAFT', recordSkpd: auth.user?.skpdNama, userSkpd: auth.user?.skpdNama }).includes('AJUKAN'),
  )
  const tersimpan = () => {
    addOpen = false
    versi++
  }
</script>

<PageHeader
  title="Pemanfaatan BMD"
  subtitle="Sewa, pinjam pakai, dan kerja sama atas barang milik daerah"
  icon="handshake"
  breadcrumbs={[{ label: 'Beranda', href: '#/' }, { label: 'Pemanfaatan' }]}
>
  {#if bolehTambah}
    <button class="btn btn--primary btn--sm" onclick={() => (addOpen = true)}>
      <Icon name="plus" size={15} /> Tambah Pemanfaatan
    </button>
  {/if}
</PageHeader>

<DaftarAlurKerja
  module="PEMANFAATAN"
  daftar={(query) => api.utilization.list(query)}
  ringkasan={(query) => api.utilization.ringkasan(query)}
  urutan="periodeMulai,desc"
  {kolom}
  {versi}
  cariLabel="Cari nomor, objek, mitra, atau SKPD"
  jenisLabel="Semua bentuk"
  jenisOpsi={{ SEWA: BENTUK.SEWA, PINJAM_PAKAI: BENTUK.PINJAM_PAKAI, KSP: BENTUK.KSP, BOT: BENTUK.BOT, KSPI: BENTUK.KSPI }}
  perhatianLabel="Berakhir dalam 90 hari"
  metrik={(r) => [
    { label: 'Nilai perjanjian berjalan', nilai: formatRupiah(r.nilai) },
    { label: 'Kontribusi per tahun', nilai: formatRupiah(r.tambahan), keterangan: 'Dari perjanjian berjalan' },
  ]}
  emptyTitle="Belum ada perjanjian pemanfaatan"
  emptyDescription="Perjanjian sewa, pinjam pakai, atau kerja sama tampil di sini."
>
  {#snippet sel(item: Utilization)}
    <td data-label="Objek">
      <a class="judul" href={`#/alur-kerja/PEMANFAATAN/${item.id}`}>{item.objek}</a>
      <span class="sub"><span class="mono">{item.nomor}</span> · {item.skpdNama}</span>
    </td>
    <td data-label="Mitra">
      {item.mitra}
      <span class="sub">{BENTUK[item.bentuk]}</span>
    </td>
    <td data-label="Nilai perjanjian" class="text-right nowrap primary">{formatRupiah(item.nilai)}</td>
    <td data-label="Masa berlaku" class="nowrap">
      {formatDate(item.periodeMulai)} s.d. {formatDate(item.periodeSelesai)}
      {#if segeraBerakhir(item)}
        <span class="sub sub--peringatan">Berakhir {formatNumber(sisaHari(item.periodeSelesai))} hari lagi</span>
      {:else if item.status === 'BERAKHIR'}
        <span class="sub">Sudah berakhir</span>
      {/if}
    </td>
  {/snippet}
</DaftarAlurKerja>

{#if addOpen}
  <PemanfaatanForm onclose={() => (addOpen = false)} onsaved={tersimpan} />
{/if}

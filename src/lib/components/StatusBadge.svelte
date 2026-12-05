<script lang="ts">
  import { titleCase } from '$lib/utils/format'

  type BadgeVariant = 'neutral' | 'success' | 'warning' | 'danger' | 'info' | 'brand' | 'purple'
  const MAP: Record<string, { label: string; variant: BadgeVariant }> = {
    // Alur kerja
    DRAFT: { label: 'Draft', variant: 'neutral' },
    DIAJUKAN: { label: 'Diajukan', variant: 'info' },
    DIVERIFIKASI: { label: 'Diverifikasi', variant: 'purple' },
    DISETUJUI: { label: 'Disetujui', variant: 'success' },
    DITOLAK: { label: 'Ditolak', variant: 'danger' },
    SELESAI: { label: 'Selesai', variant: 'success' },
    // Status aset
    AKTIF: { label: 'Aktif', variant: 'success' },
    IDLE: { label: 'Idle', variant: 'warning' },
    DIPINJAMKAN: { label: 'Dipinjamkan', variant: 'info' },
    DISEWA: { label: 'Disewa', variant: 'purple' },
    DALAM_PEMELIHARAAN: { label: 'Pemeliharaan', variant: 'warning' },
    DIHAPUSKAN: { label: 'Dihapuskan', variant: 'danger' },
    DIMUSNAHKAN: { label: 'Dimusnahkan', variant: 'danger' },
    // Kondisi
    BAIK: { label: 'Baik', variant: 'success' },
    RUSAK_RINGAN: { label: 'Rusak Ringan', variant: 'warning' },
    RUSAK_BERAT: { label: 'Rusak Berat', variant: 'danger' },
    // Pengadaan / pemanfaatan / pemeliharaan
    BERJALAN: { label: 'Berjalan', variant: 'info' },
    DIBATALKAN: { label: 'Dibatalkan', variant: 'danger' },
    BERAKHIR: { label: 'Berakhir', variant: 'neutral' },
    DIRENCANAKAN: { label: 'Direncanakan', variant: 'neutral' },
    GAGAL: { label: 'Gagal', variant: 'danger' },
    // Penatausahaan
    LENGKAP: { label: 'Lengkap', variant: 'success' },
    BELUM_LENGKAP: { label: 'Belum Lengkap', variant: 'warning' },
    SELISIH: { label: 'Selisih', variant: 'danger' },
    // Prioritas
    TINGGI: { label: 'Prioritas Tinggi', variant: 'danger' },
    SEDANG: { label: 'Prioritas Sedang', variant: 'warning' },
    RENDAH: { label: 'Prioritas Rendah', variant: 'neutral' },
  }

  let {
    status,
    label,
    dot = true,
    size = 'md',
  }: { status: string; label?: string; dot?: boolean; size?: 'sm' | 'md' } = $props()

  const entry = $derived(MAP[status] ?? { label: titleCase(status), variant: 'neutral' as BadgeVariant })
</script>

<span class="badge badge--{entry.variant}" class:badge--dot={dot} class:badge--sm={size === 'sm'}>
  {label ?? entry.label}
</span>

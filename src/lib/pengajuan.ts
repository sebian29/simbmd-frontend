/** Aturan formulir tambah pengadaan dan pemanfaatan; fungsi murni, dipakai form dan mock API. */
import type {
  Asset, Procurement, ProcurementCreate, RkbmdItem, RkbmdTersedia, Utilization, UtilizationCreate,
} from './types.ts'

/** RKBMD pengadaan yang sudah disetujui dan jumlahnya belum habis dipakai paket lain. */
export function rkbmdTersedia(rkbmd: RkbmdItem[], paket: Procurement[]): RkbmdTersedia[] {
  const terpakai = new Map<string, number>()
  for (const p of paket) {
    if (p.rkbmdId && p.workflowStatus !== 'DITOLAK') terpakai.set(p.rkbmdId, (terpakai.get(p.rkbmdId) ?? 0) + (p.jumlah ?? 0))
  }
  return rkbmd
    .filter((r) => r.jenis === 'PENGADAAN' && (r.status === 'DISETUJUI' || r.status === 'SELESAI'))
    .map((r) => ({
      id: r.id,
      nomor: r.nomor,
      skpdNama: r.skpdNama,
      tahunAnggaran: r.tahunAnggaran,
      kodeBarang: r.kodeBarang,
      namaBarang: r.namaBarang,
      program: r.program,
      jumlah: r.jumlah,
      sisa: r.jumlah - (terpakai.get(r.id) ?? 0),
      satuan: r.satuan,
    }))
    .filter((r) => r.sisa > 0)
}

type Galat<T> = Partial<Record<keyof T, string>>

export function galatPengadaan(input: ProcurementCreate, sisa: number | undefined): Galat<ProcurementCreate> {
  const g: Galat<ProcurementCreate> = {}
  if (sisa === undefined) g.rkbmdId = 'Pilih RKBMD yang sudah disetujui.'
  if (!input.paket?.trim()) g.paket = 'Isi nama paket.'
  if (input.metode !== 'SWAKELOLA' && !input.penyedia?.trim()) g.penyedia = 'Isi nama penyedia.'
  if (!Number.isInteger(input.jumlah) || input.jumlah < 1) g.jumlah = 'Jumlah harus bilangan bulat minimal 1.'
  else if (sisa !== undefined && input.jumlah > sisa) g.jumlah = `Sisa pada RKBMD hanya ${sisa}.`
  if (!(input.nilaiKontrak > 0)) g.nilaiKontrak = 'Nilai kontrak harus lebih dari nol.'
  if (!input.mulai) g.mulai = 'Isi tanggal mulai.'
  if (!input.selesai) g.selesai = 'Isi tanggal selesai.'
  else if (input.mulai && input.selesai < input.mulai) g.selesai = 'Tanggal selesai tidak boleh sebelum tanggal mulai.'
  return g
}

/** Alasan barang belum bisa dijadikan objek pemanfaatan; null bila boleh. */
export function halanganPemanfaatan(aset: Pick<Asset, 'id' | 'status'>, perjanjian: Utilization[] = [], hariIni = ''): string | null {
  if (aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN') return 'sudah dihapus dari daftar barang'
  if (aset.status === 'DISEWA' || aset.status === 'DIPINJAMKAN') return 'sedang dimanfaatkan pihak lain'
  if (aset.status === 'DALAM_PEMELIHARAAN') return 'sedang dalam pemeliharaan'
  const berjalan = perjanjian.find(
    (u) => u.asetId === aset.id && u.workflowStatus !== 'DITOLAK' && u.periodeSelesai.slice(0, 10) >= hariIni,
  )
  return berjalan ? `sudah ada pada perjanjian ${berjalan.nomor}` : null
}

export function galatPemanfaatan(input: UtilizationCreate): Galat<UtilizationCreate> {
  const g: Galat<UtilizationCreate> = {}
  if (!input.asetId) g.asetId = 'Pilih barang yang akan dimanfaatkan.'
  if (!input.mitra?.trim()) g.mitra = 'Isi nama mitra.'
  if (input.bentuk === 'SEWA' && !(input.nilai > 0)) g.nilai = 'Nilai sewa harus lebih dari nol.'
  else if (input.nilai < 0) g.nilai = 'Nilai tidak boleh negatif.'
  if (!input.periodeMulai) g.periodeMulai = 'Isi tanggal mulai.'
  if (!input.periodeSelesai) g.periodeSelesai = 'Isi tanggal berakhir.'
  else if (input.periodeMulai && input.periodeSelesai <= input.periodeMulai) g.periodeSelesai = 'Tanggal berakhir harus setelah tanggal mulai.'
  return g
}

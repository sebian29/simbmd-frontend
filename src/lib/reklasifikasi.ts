/**
 * Aturan reklasifikasi BMD: Permendagri 47/2021 Pasal 19 s.d. 25 dan Lampiran huruf F.
 * Fungsi murni agar bisa diuji dan dipakai bersama oleh UI dan mock API.
 * Backend wajib menegakkan aturan yang sama.
 */
import type { Asset, KibCode, PosAset, ReklasifikasiPosisi, ReklasifikasiSebab, ReklasifikasiTujuan } from './types'

/** Pos pencatatan untuk rekap: Aset Lainnya dan aset bersejarah dipisah dari golongan KIB asalnya. */
export const posAset = (aset: Pick<Asset, 'kib' | 'posReklasifikasi'>): PosAset =>
  aset.posReklasifikasi === 'ASET_LAINNYA' ? 'LAIN'
    : aset.posReklasifikasi === 'BERSEJARAH' ? 'SEJARAH'
    : aset.kib

export const POS_NON_KIB_LABEL = { LAIN: 'Aset Lainnya', SEJARAH: 'Aset Bersejarah' } as const

export const SEBAB_REKLASIFIKASI: Record<ReklasifikasiSebab, { label: string; pasal: string; dokumen: string[] }> = {
  KESALAHAN_KODE: { label: 'Kesalahan penggolongan dan kodefikasi', pasal: 'Pasal 20', dokumen: [] },
  PERUBAHAN_FUNGSI: { label: 'Perubahan fungsi', pasal: 'Pasal 21', dokumen: [] },
  RUSAK_BERAT: { label: 'Rusak berat atau usang', pasal: 'Pasal 22', dokumen: ['Berita acara pemeriksaan perubahan kondisi fisik'] },
  HILANG: { label: 'Hilang', pasal: 'Pasal 23', dokumen: ['Laporan kehilangan dari pihak berwenang', 'Laporan hasil inventarisasi'] },
  BERSEJARAH: { label: 'Aset bersejarah', pasal: 'Pasal 24', dokumen: ['Bukti penetapan aset bersejarah sesuai peraturan'] },
  KETENTUAN: { label: 'Ketentuan peraturan perundang-undangan', pasal: 'Pasal 25', dokumen: ['Peraturan perundang-undangan yang mewajibkan'] },
  LAINNYA: { label: 'Sebab lainnya', pasal: 'Pasal 19 ayat (3) huruf g', dokumen: [] },
}

const DOKUMEN_UMUM = [
  'Rekomendasi hasil pemeriksaan BPK atau APIP',
  'Surat pernyataan Pengguna atau Pengelola Barang',
  'Laporan hasil inventarisasi',
]

export const pilihanDokumen = (sebab: ReklasifikasiSebab): string[] => {
  const khusus = SEBAB_REKLASIFIKASI[sebab].dokumen
  return [...(khusus.length || sebab === 'BERSEJARAH' ? khusus : DOKUMEN_UMUM), 'Dokumen sumber lain yang dapat dipertanggungjawabkan']
}

export const TUJUAN_LABEL: Record<ReklasifikasiTujuan, string> = {
  KODE_LAIN: 'Pindah ke kode barang lain',
  ASET_LAINNYA: 'Pindah ke Aset Lainnya',
  BERSEJARAH: 'Pindah ke Daftar Barang Bersejarah',
  KEMBALI: 'Kembalikan ke Aset Tetap (ditemukan kembali)',
  KOMPTABILITAS: 'Ubah intrakomptabel atau ekstrakomptabel',
}

export const PREFIX_ASET_LAIN = '1.5.4'

const PREFIX_KIB: [string, KibCode][] = [
  ['1.3.1', 'A'], ['1.3.2', 'B'], ['1.3.3', 'C'], ['1.3.4', 'D'], ['1.3.5', 'E'], ['1.3.6', 'F'], ['1.5.3', 'G'],
]

export const kibDariKode = (kode: string): KibCode | undefined =>
  PREFIX_KIB.find(([prefix]) => kode === prefix || kode.startsWith(`${prefix}.`))?.[1]

type AsetDinilai = Pick<Asset, 'kib' | 'status' | 'posReklasifikasi' | 'hilang'>

/** Tujuan yang sah untuk suatu aset dan penyebab. Kosong berarti penyebab tidak berlaku. */
export function tujuanSah(aset: AsetDinilai, sebab: ReklasifikasiSebab): ReklasifikasiTujuan[] {
  if (aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN') return []
  if (aset.posReklasifikasi === 'BERSEJARAH') return []
  if (aset.posReklasifikasi === 'ASET_LAINNYA') {
    return sebab === 'HILANG' && aset.hilang ? ['KEMBALI'] : []
  }
  const asetTetap = aset.kib !== 'G'
  switch (sebab) {
    case 'KESALAHAN_KODE': return ['KODE_LAIN']
    case 'PERUBAHAN_FUNGSI': return asetTetap ? ['KODE_LAIN', 'ASET_LAINNYA'] : ['KODE_LAIN']
    case 'RUSAK_BERAT':
    case 'HILANG': return asetTetap ? ['ASET_LAINNYA'] : []
    case 'BERSEJARAH': return asetTetap ? ['BERSEJARAH'] : []
    case 'KETENTUAN': return ['KODE_LAIN']
    case 'LAINNYA': return ['KOMPTABILITAS', 'KODE_LAIN']
  }
}

/**
 * Umur ekonomis setelah aset pindah kode barang. Tanah tidak disusutkan. `null` berarti umurnya
 * belum bisa ditentukan: aset asalnya tidak disusutkan dan kode tujuan belum punya aturan umur.
 */
export function umurSetelahPindahKode(
  aset: Pick<Asset, 'umurEkonomis' | 'masaManfaatPemeliharaan'>,
  kibTujuan: KibCode,
  umurDasar: number | null,
): number | null {
  if (kibTujuan === 'A' || umurDasar === 0) return 0
  if (umurDasar !== null) return umurDasar + (aset.masaManfaatPemeliharaan ?? 0)
  return aset.umurEkonomis > 0 ? aset.umurEkonomis : null
}

/** Bagian posisi yang tidak boleh berubah selama pengajuan berjalan. Penyusutan boleh terus jalan. */
export const kunciPosisi = (p: ReklasifikasiPosisi): string =>
  JSON.stringify([p.kib, p.kodeBarang, p.pos, p.komptabilitas, p.nilaiPerolehan])

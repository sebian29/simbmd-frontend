/**
 * RKBMD menurut Permendagri 19/2016 jo. 7/2024: lima jenis rencana, masing-masing dengan kolomnya.
 * Format resmi tidak memuat biaya; anggaran disusun di RKA SKPD dengan standar harga (Pasal 19 dan 24).
 * Fungsi murni, dipakai bersama oleh form, rincian, dan mock API.
 */
import type { Asset, RkbmdItem, RkbmdJenis } from './types'

export const RKBMD_JENIS: { value: RkbmdJenis; label: string; ket: string }[] = [
  { value: 'PENGADAAN', label: 'Pengadaan', ket: 'Barang yang dibutuhkan dan belum tersedia' },
  { value: 'PEMELIHARAAN', label: 'Pemeliharaan', ket: 'Merawat barang yang digunakan' },
  { value: 'PEMANFAATAN', label: 'Pemanfaatan', ket: 'Sewa, pinjam pakai, BGS/BSG, KSP, KSPI' },
  { value: 'PEMINDAHTANGANAN', label: 'Pemindahtanganan', ket: 'Jual, tukar menukar, hibah, penyertaan modal' },
  { value: 'PENGHAPUSAN', label: 'Penghapusan', ket: 'Keluarkan dari daftar barang' },
]

export const JENIS_RKBMD_LABEL = Object.fromEntries(RKBMD_JENIS.map((j) => [j.value, j.label])) as Record<RkbmdJenis, string>

export const BENTUK_PEMANFAATAN = ['Sewa', 'Pinjam Pakai', 'BGS/BSG', 'KSP', 'KSPI']
export const BENTUK_PEMINDAHTANGANAN = ['Penjualan', 'Tukar Menukar', 'Hibah', 'Penyertaan Modal']

/** Pasal 25: barang yang tidak boleh diusulkan pemeliharaannya. */
export function halanganPemeliharaan(aset: Pick<Asset, 'kondisi' | 'status'>): string | null {
  if (aset.kondisi === 'RUSAK_BERAT') return 'Barang rusak berat tidak dapat diusulkan pemeliharaannya (Pasal 25).'
  if (aset.status === 'DISEWA') return 'Barang yang menjadi objek pemanfaatan tidak dapat diusulkan pemeliharaannya (Pasal 25).'
  return null
}

/** Kebutuhan yang belum tercukupi: usulan, dibatasi standar maksimum dikurangi barang yang bisa dioptimalkan. */
export const kebutuhanRiil = (jumlah: number, maksimum: number, optimalisasi: number): number =>
  Math.max(0, Math.min(jumlah, maksimum - optimalisasi))

export type KunciRkbmd =
  | 'skpd' | 'aset' | 'program' | 'kode' | 'jumlah' | 'maksimum' | 'optimalisasi' | 'pemeliharaan'
  | 'peruntukan' | 'bentuk' | 'jangka' | 'alasan'

const bulat = (n: number | undefined, min: number): boolean => n !== undefined && Number.isInteger(n) && n >= min

/** Isian yang belum memenuhi syarat menurut jenisnya. Kosong berarti usulan boleh disimpan. */
export function galatRkbmd(u: Partial<RkbmdItem>): Partial<Record<KunciRkbmd, string>> {
  const g: Partial<Record<KunciRkbmd, string>> = {}
  if (!u.skpdNama) g.skpd = 'Pilih SKPD pengusul.'
  if (u.jenis !== 'PENGADAAN' && !u.asetId) g.aset = 'Pilih barang dari daftar barang.'
  if (u.jenis === 'PENGADAAN') {
    if (!u.kodeBarang) g.kode = 'Pilih kode barang.'
    if (!bulat(u.kebutuhanMaksimum, 1)) g.maksimum = 'Isi standar kebutuhan maksimum, minimal 1.'
    if (!bulat(u.jumlahOptimalisasi, 0)) g.optimalisasi = 'Isi 0 bila tidak ada barang yang bisa dioptimalkan.'
    else if (!g.maksimum && (u.kebutuhanMaksimum ?? 0) <= (u.jumlahOptimalisasi ?? 0)) {
      g.optimalisasi = 'Barang yang ada sudah mencukupi standar kebutuhan, pengadaan tidak bisa diusulkan.'
    }
  }
  if ((u.jenis === 'PENGADAAN' || u.jenis === 'PEMELIHARAAN') && !u.program?.trim()) {
    g.program = 'Isi program, kegiatan, atau output dari Renja.'
  }
  if (!bulat(u.jumlah, 1)) g.jumlah = 'Jumlah harus bilangan bulat minimal 1.'
  if (u.jenis === 'PEMELIHARAAN' && !u.namaPemeliharaan?.trim()) g.pemeliharaan = 'Isi pemeliharaan yang diusulkan.'
  if (u.jenis === 'PEMANFAATAN') {
    if (!u.peruntukan?.trim()) g.peruntukan = 'Isi rencana peruntukan.'
    if (!u.jangkaWaktu?.trim()) g.jangka = 'Isi jangka waktu.'
  }
  if ((u.jenis === 'PEMANFAATAN' || u.jenis === 'PEMINDAHTANGANAN') && !u.bentuk) g.bentuk = 'Pilih bentuknya.'
  if ((u.jenis === 'PEMINDAHTANGANAN' || u.jenis === 'PENGHAPUSAN') && !u.alasan?.trim()) g.alasan = 'Isi alasan.'
  return g
}

/** Kolom format resmi yang khas per jenis, untuk rincian usulan. */
export function rincianRkbmd(u: Partial<RkbmdItem>): [string, string][] {
  type Baris = [string, string | undefined]
  const jml = (n: number | undefined) => (n === undefined ? undefined : `${n} ${u.satuan ?? ''}`.trim())
  const rp = (n: number | undefined) => (n === undefined ? undefined : `Rp ${n.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`)
  const barang: Baris[] = [['Kode barang', u.kodeBarang], ['Nama barang', u.namaBarang]]
  const identitas: Baris[] = [...barang, ['Spesifikasi', u.spesifikasi], ['NIBAR', u.nibar]]
  const khusus: Record<RkbmdJenis, Baris[]> = {
    PENGADAAN: [
      ['Program/kegiatan/output', u.program], ...barang, ['Jumlah diusulkan', jml(u.jumlah)],
      ['Standar kebutuhan maksimum', jml(u.kebutuhanMaksimum)], ['Barang yang dapat dioptimalkan', jml(u.jumlahOptimalisasi)],
      ['Kebutuhan riil', jml(u.kebutuhanRiil)],
    ],
    PEMELIHARAAN: [
      ['Program/kegiatan/output', u.program], ...barang, ['Jumlah barang', jml(u.jumlah)], ['Status barang', u.statusBarang],
      ['Kondisi', u.kondisi === 'BAIK' ? 'Baik' : u.kondisi === 'RUSAK_RINGAN' ? 'Rusak ringan' : undefined],
      ['Usulan pemeliharaan', u.namaPemeliharaan],
    ],
    PEMANFAATAN: [
      ...identitas, ['Jumlah atau luas', jml(u.jumlah)], ['Lokasi', u.lokasi], ['Peruntukan', u.peruntukan],
      ['Bentuk pemanfaatan', u.bentuk], ['Jangka waktu', u.jangkaWaktu],
    ],
    PEMINDAHTANGANAN: [
      ...identitas, ['Jumlah', jml(u.jumlah)], ['Lokasi', u.lokasi], ['Nilai perolehan', rp(u.nilaiPerolehan)],
      ['Bentuk pemindahtanganan', u.bentuk], ['Alasan', u.alasan],
    ],
    PENGHAPUSAN: [...identitas, ['Jumlah', jml(u.jumlah)], ['Nilai perolehan', rp(u.nilaiPerolehan)], ['Alasan', u.alasan]],
  }
  const baris: Baris[] = u.jenis ? [...khusus[u.jenis], ['Keterangan', u.keterangan]] : []
  return baris.filter((b): b is [string, string] => Boolean(b[1]))
}

/** Impor referensi dari CSV atau Excel: pembacaan tabel dan validasi, dipakai layar impor dan mock. */
import { siapkanKodefikasi } from './kodefikasi-impor.ts'
import { kodeInduk, levelDariKode, rapikanKodeUnit } from './organisasi.ts'
import { CARA_BERPAGU } from './sumber-dana.ts'
import { CARA_PEROLEHAN_LABEL } from './types.ts'

export type JenisImpor = 'skpd' | 'lokasi' | 'dana' | 'kodefikasi' | 'aset'

/** Jenis yang dikirim sebagai baris mentah per kolom; kodefikasi dan aset punya bentuk kiriman sendiri. */
export type JenisReferensi = Exclude<JenisImpor, 'kodefikasi' | 'aset'>

export type BarisImpor = Record<string, string>

export interface HasilImpor {
  ditambahkan: number
  diperbarui: number
  /** Baris yang ditolak server. Hanya dipakai impor yang boleh diterima sebagian (kodefikasi); `indeks` dihitung dari 0 di dalam kiriman. */
  galat?: { indeks: number; pesan: string }[]
}

/** Jumlah baris per permintaan ke server. */
export const UKURAN_BATCH = 250

export const MAKS_BARIS: Record<JenisImpor, number> = { skpd: 2000, lokasi: 2000, dana: 2000, kodefikasi: 20000, aset: 20000 }

export const JENIS_LOKASI = ['GEDUNG', 'TANAH', 'RUANGAN', 'GUDANG', 'LAINNYA']

export const KOLOM_IMPOR: Record<JenisImpor, { label: string; wajib: string[]; pilihan: string[]; contoh: string[]; contohLain?: string[][] }> = {
  skpd: {
    label: 'organisasi',
    wajib: ['kode', 'nama'],
    pilihan: ['singkatan', 'kepala', 'pengurus_barang', 'alamat', 'telepon'],
    contoh: ['01.01.01', 'Dinas Contoh', 'DISCON', 'Nama Kepala', 'Nama Pengurus', 'Jalan Contoh Nomor 1', '(021) 000000'],
    contohLain: [
      ['01', 'Urusan Contoh', '', '', '', '', ''],
      ['01.01', 'Bidang Contoh', '', '', '', '', ''],
      ['01.01.01.00001', 'UPTD Contoh', '', 'Nama Kepala UPTD', '', '', ''],
    ],
  },
  lokasi: {
    label: 'lokasi',
    wajib: ['nama', 'skpd', 'jenis'],
    pilihan: ['alamat', 'luas', 'kode_unit'],
    contoh: ['Gedung A', 'Dinas Contoh', 'GEDUNG', 'Jalan Contoh Nomor 1', '500', '01.01.01.00001'],
  },
  dana: {
    label: 'sumber dana',
    wajib: ['kode', 'nama', 'tahun', 'jenis'],
    pilihan: ['pagu'],
    contoh: ['1.01', 'APBD Murni', '2026', 'APBD', '1000000000'],
    contohLain: [['1.04', 'Hibah Pemerintah Pusat', '2026', 'HIBAH', '']],
  },
  kodefikasi: {
    label: 'kodefikasi barang',
    wajib: ['kode', 'nama'],
    pilihan: ['level', 'kode_induk', 'satuan', 'uraian', 'status'],
    contoh: ['1.3', 'Aset Tetap', 'Akun', '', '', 'Barang milik daerah lebih dari satu tahun', 'Aktif'],
    contohLain: [
      ['1.3.2', 'Peralatan dan Mesin', 'Kelompok', '1.3', '', '', 'Aktif'],
      ['1.3.2.02', 'Peralatan Komputer', 'Jenis', '1.3.2', '', '', 'Aktif'],
      ['1.3.2.02.01', 'Komputer dan Laptop', 'Objek', '1.3.2.02', 'Unit', '', 'Aktif'],
    ],
  },
  aset: {
    label: 'aset',
    wajib: ['nama', 'kode', 'skpd', 'lokasi', 'tanggal_perolehan', 'nilai_perolehan'],
    pilihan: ['ruangan', 'kondisi', 'cara_perolehan', 'sumber_dana', 'nomor_dokumen', 'umur_ekonomis', 'merk', 'tipe', 'luas', 'spesifikasi'],
    contoh: ['Laptop Staf', '1.3.2.02.01.01.01.01', 'DISDIK', 'Gedung A DISDIK', '2026-03-15', '14.500.000,00', 'Ruang 101', 'Baik', 'APBD', '', 'BAST/001/2026', '', 'Lenovo', 'ThinkPad', '', ''],
  },
}

/** Judul kolom dan baris contoh untuk templat. */
export const tabelTemplat = (jenis: JenisImpor): string[][] => {
  const k = KOLOM_IMPOR[jenis]
  return [[...k.wajib, ...k.pilihan], k.contoh, ...(k.contohLain ?? [])]
}

const selCsv = (v: string) => (/[;"\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)

export const templatCsv = (jenis: JenisImpor): string => `${tabelTemplat(jenis).map((b) => b.map(selCsv).join(';')).join('\r\n')}\r\n`

/** Nama kolom lain yang sering dipakai di berkas, dipetakan ke nama kolom templat. */
const ALIAS_KOLOM: Record<string, string> = {
  kode_rekening: 'kode',
  kode_barang: 'kode',
  nama_rekening: 'nama',
  nama_barang: 'nama',
  tingkatan: 'level',
  tingkat: 'level',
  induk: 'kode_induk',
  parent: 'kode_induk',
  kode_parent: 'kode_induk',
  kode_rekening_induk: 'kode_induk',
  aktif: 'status',
}

const namaKolom = (s: string): string => {
  const k = s.trim().toLowerCase().replace(/[\s-]+/g, '_')
  return ALIAS_KOLOM[k] ?? k
}

/** Pemisah `;` atau `,` ditentukan dari baris judul; mendukung nilai berkutip. */
export function tabelCsv(teks: string): string[][] {
  const isi = teks.replace(/^﻿/, '')
  const judul = isi.split(/\r?\n/, 1)[0]
  const pemisah = judul.split(';').length >= judul.split(',').length ? ';' : ','
  const baris: string[][] = [[]]
  let sel = ''
  let kutip = false
  for (let i = 0; i < isi.length; i++) {
    const c = isi[i]
    if (kutip) {
      if (c !== '"') sel += c
      else if (isi[i + 1] === '"') sel += isi[++i]
      else kutip = false
    } else if (c === '"' && sel === '') kutip = true
    else if (c === pemisah) {
      baris[baris.length - 1].push(sel)
      sel = ''
    } else if (c === '\n') {
      baris[baris.length - 1].push(sel)
      sel = ''
      baris.push([])
    } else if (c !== '\r') sel += c
  }
  baris[baris.length - 1].push(sel)
  return baris
}

/** Baris pertama menjadi judul kolom; baris kosong dibuang. */
export function barisDariTabel(tabel: string[][]): BarisImpor[] {
  if (!tabel.length) return []
  const kolom = tabel[0].map(namaKolom)
  return tabel
    .slice(1)
    .filter((b) => b.some((s) => s.trim()))
    .map((b) => Object.fromEntries(kolom.map((nama, i) => [nama, (b[i] ?? '').trim()])))
}

export const bacaCsv = (teks: string): BarisImpor[] => barisDariTabel(tabelCsv(teks))

/** CSV dari Excel lama sering bukan UTF-8; bila bukan, dibaca sebagai Windows-1252. */
export function dekodeTeks(buf: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('windows-1252').decode(buf)
  }
}

/** Kolom di berkas yang tidak dipakai impor ini; hanya peringatan. */
export function kolomAsing(jenis: JenisImpor, baris: BarisImpor[]): string[] {
  const dikenal = new Set([...KOLOM_IMPOR[jenis].wajib, ...KOLOM_IMPOR[jenis].pilihan])
  return Object.keys(baris[0] ?? {}).filter((k) => k && !dikenal.has(k))
}

export const angkaRupiah = (s: string): number =>
  /^(\d+|\d{1,3}(\.\d{3})+)$/.test(s) ? Number(s.replace(/\./g, '')) : NaN

export const kunciBaris = (jenis: JenisImpor, b: BarisImpor): string =>
  (jenis === 'lokasi' ? [b.skpd, b.nama] : jenis === 'dana' ? [b.kode, b.tahun] : [rapikanKodeUnit(b.kode ?? '') || b.kode])
    .map((s) => (s ?? '').trim().toLowerCase())
    .join('|')

/** Kolom wajib yang tidak ada di judul berkas; kosong bila lengkap. */
export const kolomKurang = (jenis: JenisImpor, baris: BarisImpor[]): string[] =>
  baris.length ? KOLOM_IMPOR[jenis].wajib.filter((k) => !(k in baris[0])) : []

/**
 * Nomor baris mengikuti berkas: baris judul adalah baris 1. `rujukan` berisi nama SKPD (impor lokasi)
 * atau kode unit yang sudah ada (impor organisasi).
 */
export function galatImpor(jenis: JenisImpor, baris: BarisImpor[], rujukan: string[] = []): string[] {
  if (jenis === 'kodefikasi') return siapkanKodefikasi(baris).galat
  if (!baris.length) return ['Tidak ada baris data.']
  if (baris.length > MAKS_BARIS[jenis]) return [`Maksimal ${MAKS_BARIS[jenis]} baris per impor.`]
  const galat: string[] = []
  const terpakai = new Set<string>()
  const skpd = new Set(rujukan.map((n) => n.toLowerCase()))
  const kodeAda = new Set(jenis === 'skpd' ? [...rujukan, ...baris.map((b) => rapikanKodeUnit(b.kode ?? ''))] : [])
  baris.forEach((b, i) => {
    const no = `Baris ${i + 2}`
    const kosong = KOLOM_IMPOR[jenis].wajib.filter((k) => !b[k]?.trim())
    if (kosong.length) return galat.push(`${no}: ${kosong.join(', ')} wajib diisi.`)
    const kunci = kunciBaris(jenis, b)
    if (terpakai.has(kunci)) galat.push(`${no}: data ganda di dalam berkas.`)
    terpakai.add(kunci)
    if (jenis === 'skpd') {
      const kode = rapikanKodeUnit(b.kode)
      if (!kode) return galat.push(`${no}: kode harus berbentuk 01, 01.01, 01.01.01, 01.01.01.00001, atau 01.01.01.00001.00001.`)
      const level = levelDariKode(kode)
      if (level === 'PENGGUNA' && !b.singkatan?.trim()) galat.push(`${no}: singkatan wajib diisi untuk SKPD.`)
      // Urusan dan bidang dibuat otomatis bila belum ada; unit di bawah SKPD butuh induk.
      const induk = kodeInduk(kode)
      if (rujukan.length && (level === 'KUASA' || level === 'SUB_KUASA') && induk && !kodeAda.has(induk)) {
        galat.push(`${no}: induk ${induk} belum ada di berkas maupun di master.`)
      }
    }
    if (jenis === 'lokasi') {
      if (!JENIS_LOKASI.includes(b.jenis.toUpperCase())) galat.push(`${no}: jenis harus ${JENIS_LOKASI.join(', ')}.`)
      if (!skpd.has(b.skpd.toLowerCase())) galat.push(`${no}: SKPD "${b.skpd}" belum terdaftar.`)
      if (b.luas && Number.isNaN(angkaRupiah(b.luas))) galat.push(`${no}: luas harus angka bulat.`)
      if (b.kode_unit && !rapikanKodeUnit(b.kode_unit)) galat.push(`${no}: kode_unit tidak sah.`)
    }
    if (jenis === 'dana') {
      if (!/^\d{4}$/.test(b.tahun)) galat.push(`${no}: tahun harus 4 digit.`)
      const cara = b.jenis.toUpperCase()
      if (!(cara in CARA_PEROLEHAN_LABEL)) galat.push(`${no}: jenis harus ${Object.keys(CARA_PEROLEHAN_LABEL).join(', ')}.`)
      else if ((CARA_BERPAGU as string[]).includes(cara) && !b.pagu) galat.push(`${no}: pagu wajib diisi untuk ${cara}.`)
      if (b.pagu && Number.isNaN(angkaRupiah(b.pagu))) galat.push(`${no}: pagu harus angka bulat.`)
    }
  })
  return galat
}

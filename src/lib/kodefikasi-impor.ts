/** Impor kodefikasi barang: membaca level dan induk dari berkas, memvalidasi, dan mengurutkan induk lebih dulu. */
import type { BarisImpor } from './impor.ts'
import { KODEFIKASI_LEVEL_LABEL, KODEFIKASI_LEVEL_ORDER, type KodefikasiLevel } from './types.ts'

export const MAKS_BARIS_KODEFIKASI = 20000

const POLA_KODE = /^\d+(\.\d+)*$/
const MAKS = { kode: 30, nama: 160, satuan: 30, uraian: 500 }

/** Baris yang sudah dibersihkan dan siap dikirim. `nomorBaris` mengacu ke nomor baris di berkas (judul = baris 1). */
export interface BarisKodefikasi {
  nomorBaris: number
  kode: string
  nama: string
  level: KodefikasiLevel
  kodeInduk: string | null
  satuan?: string
  uraian?: string
  /** Kosong berarti tidak mengubah status kode yang sudah ada; kode baru dibuat aktif. */
  aktif?: boolean
}

/** Menerima nama level, labelnya, atau urutannya (1 sampai 7). */
export function levelDariTeks(teks: string): KodefikasiLevel | null {
  const s = teks.trim()
  if (!s) return null
  if (/^[1-7]$/.test(s)) return KODEFIKASI_LEVEL_ORDER[Number(s) - 1]
  const kunci = s.toUpperCase().replace(/[\s-]+/g, '_')
  return KODEFIKASI_LEVEL_ORDER.find((l) => l === kunci || KODEFIKASI_LEVEL_LABEL[l].toUpperCase().replace(/[\s-]+/g, '_') === kunci) ?? null
}

/** Kode dua ruas (1.3) adalah akun; setiap ruas tambahan turun satu level. */
export const levelDariKode = (kode: string): KodefikasiLevel | null => KODEFIKASI_LEVEL_ORDER[kode.split('.').length - 2] ?? null

export const indukDariKode = (kode: string): string | null => {
  const ruas = kode.split('.')
  return ruas.length > 1 ? ruas.slice(0, -1).join('.') : null
}

export const urutanLevel = (level: KodefikasiLevel): number => KODEFIKASI_LEVEL_ORDER.indexOf(level)

const bacaAktif = (teks: string): boolean | null | undefined => {
  const s = teks.trim().toLowerCase()
  if (!s) return undefined
  if (['aktif', 'ya', 'y', 'true', '1'].includes(s)) return true
  if (['nonaktif', 'tidak aktif', 'tidak', 'n', 'false', '0'].includes(s)) return false
  return null
}

export interface HasilSiap {
  /** Terurut dari level teratas, sehingga induk selalu diproses sebelum anaknya. */
  baris: BarisKodefikasi[]
  galat: string[]
}

export function siapkanKodefikasi(mentah: BarisImpor[]): HasilSiap {
  if (!mentah.length) return { baris: [], galat: ['Tidak ada baris data.'] }
  if (mentah.length > MAKS_BARIS_KODEFIKASI) return { baris: [], galat: [`Maksimal ${MAKS_BARIS_KODEFIKASI.toLocaleString('id-ID')} baris per berkas.`] }

  const galat: string[] = []
  const ada = Object.keys(mentah[0])
  const kurang = ['kode', 'nama'].filter((k) => !ada.includes(k))
  if (kurang.length) return { baris: [], galat: [`Kolom wajib tidak ada di berkas: ${kurang.join(', ')}.`] }

  const baris: BarisKodefikasi[] = []
  const terlihat = new Map<string, number>()
  mentah.forEach((b, i) => {
    const no = `Baris ${i + 2}`
    const kode = (b.kode ?? '').trim()
    const nama = (b.nama ?? '').trim()
    if (!kode || !nama) return galat.push(`${no}: ${[!kode && 'kode', !nama && 'nama'].filter(Boolean).join(', ')} wajib diisi.`)
    if (!POLA_KODE.test(kode)) return galat.push(`${no}: kode "${kode}" hanya boleh angka yang dipisah titik, contoh 1.3.2.02.`)
    if (kode.length > MAKS.kode) return galat.push(`${no}: kode maksimal ${MAKS.kode} karakter.`)
    if (nama.length > MAKS.nama) return galat.push(`${no}: nama maksimal ${MAKS.nama} karakter.`)
    const pertama = terlihat.get(kode)
    if (pertama) return galat.push(`${no}: kode ${kode} sudah ada di baris ${pertama}.`)
    terlihat.set(kode, i + 2)

    const levelTeks = (b.level ?? '').trim()
    const level = levelTeks ? levelDariTeks(levelTeks) : levelDariKode(kode)
    if (!level) {
      return galat.push(
        levelTeks
          ? `${no}: level "${levelTeks}" tidak dikenal. Pakai ${KODEFIKASI_LEVEL_ORDER.map((l) => KODEFIKASI_LEVEL_LABEL[l]).join(', ')}.`
          : `${no}: level tidak bisa dibaca dari kode ${kode}, isi kolom level.`,
      )
    }

    const indukTeks = (b.kode_induk ?? '').trim()
    if (indukTeks && !POLA_KODE.test(indukTeks)) return galat.push(`${no}: kode induk "${indukTeks}" tidak valid.`)
    if (level === 'AKUN' && indukTeks) return galat.push(`${no}: level Akun tidak punya induk.`)
    const kodeInduk = level === 'AKUN' ? null : indukTeks || indukDariKode(kode)
    if (level !== 'AKUN' && !kodeInduk) return galat.push(`${no}: induk tidak bisa ditentukan dari kode ${kode}, isi kolom kode_induk.`)
    if (kodeInduk === kode) return galat.push(`${no}: induk tidak boleh sama dengan kodenya.`)

    const satuan = (b.satuan ?? '').trim()
    const uraian = (b.uraian ?? '').trim()
    if (satuan.length > MAKS.satuan) return galat.push(`${no}: satuan maksimal ${MAKS.satuan} karakter.`)
    if (uraian.length > MAKS.uraian) return galat.push(`${no}: uraian maksimal ${MAKS.uraian} karakter.`)
    const aktif = bacaAktif(b.status ?? '')
    if (aktif === null) return galat.push(`${no}: status harus Aktif atau Nonaktif.`)

    baris.push({ nomorBaris: i + 2, kode, nama, level, kodeInduk, ...(satuan && { satuan }), ...(uraian && { uraian }), ...(aktif !== undefined && { aktif }) })
  })

  // Induk yang ada di berkas harus tepat satu level di atas anaknya.
  const levelKode = new Map(baris.map((b) => [b.kode, b.level]))
  for (const b of baris) {
    const levelInduk = b.kodeInduk ? levelKode.get(b.kodeInduk) : undefined
    if (levelInduk && urutanLevel(levelInduk) !== urutanLevel(b.level) - 1) {
      galat.push(`Baris ${b.nomorBaris}: induk ${b.kodeInduk} berlevel ${KODEFIKASI_LEVEL_LABEL[levelInduk]}, seharusnya ${KODEFIKASI_LEVEL_LABEL[KODEFIKASI_LEVEL_ORDER[urutanLevel(b.level) - 1]]}.`)
    }
  }

  return { baris: [...baris].sort((a, b) => urutanLevel(a.level) - urutanLevel(b.level) || a.nomorBaris - b.nomorBaris), galat }
}

/** Jumlah baris per level, urut dari Akun, untuk pratinjau sebelum impor. */
export const hitungPerLevel = (baris: BarisKodefikasi[]): { level: KodefikasiLevel; jumlah: number }[] =>
  KODEFIKASI_LEVEL_ORDER.map((level) => ({ level, jumlah: baris.filter((b) => b.level === level).length })).filter((l) => l.jumlah)

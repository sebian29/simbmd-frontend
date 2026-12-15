/** Pengiriman impor bertahap: membagi baris, melaporkan kemajuan, dan bisa dihentikan di antara batch. */

export const bagiBatch = <T>(item: T[], ukuran: number): T[][] => {
  const hasil: T[][] = []
  for (let i = 0; i < item.length; i += ukuran) hasil.push(item.slice(i, i + ukuran))
  return hasil
}

export interface KemajuanBatch<R> {
  /** Batch yang baru selesai, mulai dari 1. */
  batch: number
  jumlahBatch: number
  /** Baris yang sudah terkirim, termasuk batch ini. */
  baris: number
  totalBaris: number
  hasil: R
}

export interface HasilBatch<R> {
  hasil: R[]
  /** Baris yang sudah terkirim sebelum selesai atau dihentikan. */
  terkirim: number
  dihentikan: boolean
}

/**
 * Mengirim batch satu per satu. Berhenti di antara batch bila `sinyal` dibatalkan; batch yang sedang
 * berjalan tetap dituntaskan. Galat dari `kirim` dilempar apa adanya.
 */
export async function kirimBertahap<T, R>(
  baris: T[],
  ukuran: number,
  kirim: (batch: T[], awal: number) => Promise<R>,
  opsi: { sinyal?: AbortSignal; onBatch?: (k: KemajuanBatch<R>) => void } = {},
): Promise<HasilBatch<R>> {
  const daftar = bagiBatch(baris, ukuran)
  const hasil: R[] = []
  let terkirim = 0
  for (let i = 0; i < daftar.length; i++) {
    if (opsi.sinyal?.aborted) return { hasil, terkirim, dihentikan: true }
    const r = await kirim(daftar[i], terkirim)
    terkirim += daftar[i].length
    hasil.push(r)
    opsi.onBatch?.({ batch: i + 1, jumlahBatch: daftar.length, baris: terkirim, totalBaris: baris.length, hasil: r })
  }
  return { hasil, terkirim, dihentikan: false }
}

/** Sisa waktu dari laju sejauh ini; null selama belum ada yang selesai. */
export function sisaMs(mulaiMs: number, selesai: number, total: number, sekarangMs: number): number | null {
  if (selesai <= 0 || total <= 0) return null
  return Math.max(0, Math.round(((sekarangMs - mulaiMs) / selesai) * (total - selesai)))
}

export function teksSisa(ms: number): string {
  const detik = Math.ceil(ms / 1000)
  if (detik < 5) return 'beberapa detik lagi'
  if (detik < 60) return `sekitar ${detik} detik lagi`
  const menit = Math.floor(detik / 60)
  const sisa = detik % 60
  return `sekitar ${menit} menit${sisa >= 5 && menit < 10 ? ` ${sisa} detik` : ''} lagi`
}

export const persen = (selesai: number, total: number): number => (total <= 0 ? 0 : Math.min(100, Math.floor((selesai / total) * 100)))

export const teksUkuran = (byte: number): string =>
  byte < 1024 ? `${byte} B` : byte < 1024 * 1024 ? `${(byte / 1024).toFixed(1)} KB` : `${(byte / 1024 / 1024).toFixed(1)} MB`

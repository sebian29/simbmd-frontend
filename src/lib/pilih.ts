/**
 * Ambil satu halaman dari daftar besar tanpa mengurutkan seluruhnya.
 * Pembanding harus total (tidak pernah 0 untuk dua baris berbeda) agar halaman tidak tumpang tindih.
 */
export function halamanTerurut<T>(daftar: readonly T[], banding: (a: T, b: T) => number, awal: number, akhir: number): T[] {
  const salinan = daftar.slice()
  if (akhir < salinan.length) sisihkan(salinan, akhir, banding)
  return salinan.slice(0, akhir).sort(banding).slice(awal)
}

/** Quickselect tiga arah: sesudahnya `k` elemen terkecil berada di depan. */
function sisihkan<T>(a: T[], k: number, banding: (a: T, b: T) => number): void {
  let kiri = 0
  let kanan = a.length - 1
  while (kiri < kanan) {
    const pivot = a[kiri + Math.floor(Math.random() * (kanan - kiri + 1))]
    let kecil = kiri
    let besar = kanan
    let i = kiri
    while (i <= besar) {
      const c = banding(a[i], pivot)
      if (c < 0) {
        const t = a[kecil]; a[kecil++] = a[i]; a[i++] = t
      } else if (c > 0) {
        const t = a[besar]; a[besar--] = a[i]; a[i] = t
      } else i += 1
    }
    if (k < kecil) kanan = kecil - 1
    else if (k > besar + 1) kiri = besar + 1
    else return
  }
}

/** Pembanding teks biasa: cukup untuk kode dan tanggal ISO, jauh lebih cepat dari localeCompare. */
export const bandingTeks = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)

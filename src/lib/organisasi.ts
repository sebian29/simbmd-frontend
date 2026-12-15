/**
 * Master organisasi berjenjang (adjacency list): Urusan, Bidang, Pengguna Barang (SKPD),
 * Kuasa Pengguna, Sub Kuasa Pengguna. Tiga level teratas membentuk kode pengguna 6 digit
 * pada kode lokasi Permendagri 108/2016; dua level di bawahnya masing-masing 5 digit.
 */

export type LevelUnit = 'URUSAN' | 'BIDANG' | 'PENGGUNA' | 'KUASA' | 'SUB_KUASA'

export const LEVEL_UNIT: LevelUnit[] = ['URUSAN', 'BIDANG', 'PENGGUNA', 'KUASA', 'SUB_KUASA']

export const LEVEL_UNIT_LABEL: Record<LevelUnit, string> = {
  URUSAN: 'Urusan',
  BIDANG: 'Bidang',
  PENGGUNA: 'SKPD',
  KUASA: 'Kuasa Pengguna',
  SUB_KUASA: 'Sub Kuasa Pengguna',
}

const LEBAR = [2, 2, 2, 5, 5]

export const lebarSegmen = (level: LevelUnit): number => LEBAR[LEVEL_UNIT.indexOf(level)]

/** Kode lengkap bertitik. Menerima juga angka tanpa titik (6 digit = SKPD). Kosong bila tidak sah. */
export function rapikanKodeUnit(kode: string): string {
  const teks = kode.trim()
  if (/^\d+$/.test(teks)) {
    const segmen: string[] = []
    let awal = 0
    for (const lebar of LEBAR) {
      if (awal >= teks.length) break
      segmen.push(teks.slice(awal, (awal += lebar)))
    }
    return awal === teks.length ? segmen.join('.') : ''
  }
  const segmen = teks.split('.')
  return segmen.length <= LEBAR.length && segmen.every((s, i) => new RegExp(`^\\d{${LEBAR[i]}}$`).test(s))
    ? teks
    : ''
}

/** Untuk kode yang sudah rapi. */
export const levelDariKode = (kode: string): LevelUnit => LEVEL_UNIT[kode.split('.').length - 1]

export const kodeInduk = (kode: string): string | null => {
  const titik = kode.lastIndexOf('.')
  return titik < 0 ? null : kode.slice(0, titik)
}

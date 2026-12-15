/** Pilihan ukuran data contoh. Disimpan di peramban karena mock dibuat ulang setiap halaman dimuat. */
export type UkuranData = 'sedikit' | 'masif'

export const UKURAN_DATA: Record<UkuranData, { label: string; jumlah: number; ket: string }> = {
  sedikit: { label: 'Data sedikit', jumlah: 450, ket: '450 aset, cepat dimuat' },
  masif: { label: 'Data masif', jumlah: 1_000_000, ket: '1.000.000 aset, untuk uji performa' },
}

const KUNCI = 'simbmd.ukuran_data'

export const bacaUkuranData = (): UkuranData =>
  globalThis.localStorage?.getItem(KUNCI) === 'masif' ? 'masif' : 'sedikit'

export const simpanUkuranData = (ukuran: UkuranData): void => globalThis.localStorage?.setItem(KUNCI, ukuran)

/** Kemajuan pembuatan data 0 sampai 1, dipancarkan sebagai event `simbmd:data`. */
export const laporKemajuan = (porsi: number): void => {
  globalThis.window?.dispatchEvent(new CustomEvent('simbmd:data', { detail: porsi }))
}

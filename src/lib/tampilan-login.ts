/** Konfigurasi halaman login. Dibaca tanpa token, jadi jangan menaruh data rahasia di sini. */
export interface TampilanLogin {
  /** Data URL; null memakai logo instansi, lalu lambang bawaan. */
  logo: string | null
  /** Data URL; null memakai latar bawaan. */
  latar: string | null
  /** Kosong memakai teks bawaan. */
  judul: string
  deskripsi: string
}

export const TAMPILAN_LOGIN_BAWAAN: TampilanLogin = { logo: null, latar: null, judul: '', deskripsi: '' }

export const UKURAN_LOGO_LOGIN_MAKS = 512 * 1024
/** Berkas latar asli; sebelum disimpan diperkecil menjadi JPEG. */
export const UKURAN_LATAR_ASLI_MAKS = 8 * 1024 * 1024
export const UKURAN_LATAR_MAKS = 1.5 * 1024 * 1024
export const LEBAR_LATAR_MAKS = 1600
export const PANJANG_JUDUL_MAKS = 120
export const PANJANG_DESKRIPSI_MAKS = 300

const GAMBAR = /^data:image\/(png|jpeg|webp);base64,/

/** Data URL base64 kira-kira 4/3 ukuran berkasnya. */
const terlaluBesar = (dataUrl: string, maks: number) => dataUrl.length > maks * 1.4

export function galatTampilanLogin(t: TampilanLogin): string[] {
  const g: string[] = []
  if (t.logo && !GAMBAR.test(t.logo)) g.push('Logo harus berupa gambar PNG, JPG, atau WEBP.')
  if (t.logo && terlaluBesar(t.logo, UKURAN_LOGO_LOGIN_MAKS)) g.push('Ukuran logo maksimal 512 KB.')
  if (t.latar && !GAMBAR.test(t.latar)) g.push('Latar harus berupa gambar PNG, JPG, atau WEBP.')
  if (t.latar && terlaluBesar(t.latar, UKURAN_LATAR_MAKS)) g.push('Gambar latar masih terlalu besar. Pilih gambar yang lebih kecil.')
  if (t.judul.length > PANJANG_JUDUL_MAKS) g.push(`Judul maksimal ${PANJANG_JUDUL_MAKS} karakter.`)
  if (t.deskripsi.length > PANJANG_DESKRIPSI_MAKS) g.push(`Deskripsi maksimal ${PANJANG_DESKRIPSI_MAKS} karakter.`)
  return g
}

/** Model dan validasi setup awal. Dipakai wizard, Pengaturan, mock, dan kop laporan. */

export type TingkatPemerintah = 'PROVINSI' | 'KABUPATEN' | 'KOTA'

export const TINGKAT_LABEL: Record<TingkatPemerintah, string> = {
  PROVINSI: 'Provinsi',
  KABUPATEN: 'Kabupaten',
  KOTA: 'Kota',
}

export interface InstansiProfil {
  tingkat: TingkatPemerintah
  /** Nama daerah tanpa kata Provinsi, Kabupaten, atau Kota. */
  namaDaerah: string
  provinsi: string
  /** Kode wilayah 2 digit untuk kode lokasi barang. Kabupaten/kota dikosongkan pada tingkat provinsi. */
  kodeProvinsi: string
  kodeKabKota: string
  ibuKota: string
  alamat: string
  kodePos: string
  telepon: string
  email: string
  /** Data URL gambar. null berarti memakai lambang bawaan. */
  logo: string | null
}

export interface PejabatDaerah {
  kepalaDaerahNama: string
  pengelolaNama: string
  pengelolaNip: string
  penatausahaanNama: string
  penatausahaanNip: string
}

export interface PengaturanInstansi {
  instansi: InstansiProfil
  pejabat: PejabatDaerah
  tahunAnggaran: number
}

export interface AkunAwal {
  nama: string
  nip: string
  email: string
  username: string
  password: string
}

export interface SetupStatus {
  selesai: boolean
  instansi: InstansiProfil | null
  tahunAnggaran: number | null
}

export const PANJANG_PASSWORD_MIN = 12
export const UKURAN_LOGO_MAKS = 2 * 1024 * 1024

export function galatPasswordBaru(lama: string, baru: string, ulang: string): string {
  if (baru.length < PANJANG_PASSWORD_MIN || !/[a-zA-Z]/.test(baru) || !/\d/.test(baru)) {
    return `Password baru minimal ${PANJANG_PASSWORD_MIN} karakter dan memuat huruf serta angka.`
  }
  if (baru === lama) return 'Password baru harus berbeda dari password sementara.'
  return baru === ulang ? '' : 'Ulangan password tidak sama.'
}

export const profilKosong = (): InstansiProfil => ({
  tingkat: 'KABUPATEN',
  namaDaerah: '',
  provinsi: '',
  kodeProvinsi: '',
  kodeKabKota: '',
  ibuKota: '',
  alamat: '',
  kodePos: '',
  telepon: '',
  email: '',
  logo: null,
})

export const pejabatKosong = (): PejabatDaerah => ({
  kepalaDaerahNama: '',
  pengelolaNama: '',
  pengelolaNip: '',
  penatausahaanNama: '',
  penatausahaanNip: '',
})

export const akunKosong = (): AkunAwal => ({ nama: '', nip: '', email: '', username: '', password: '' })

export const namaPemerintah = (p: InstansiProfil): string =>
  `Pemerintah ${TINGKAT_LABEL[p.tingkat]} ${p.namaDaerah.trim()}`.trim()

export const alamatLengkap = (p: InstansiProfil): string =>
  [p.alamat, p.ibuKota, p.provinsi].map((s) => s.trim()).filter(Boolean).join(', ') +
  (p.kodePos.trim() ? ` ${p.kodePos.trim()}` : '')

export const barisKontak = (p: InstansiProfil): string =>
  [p.telepon.trim() && `Telepon: ${p.telepon.trim()}`, p.email.trim() && `Pos-el: ${p.email.trim()}`]
    .filter(Boolean)
    .join(' | ')

const kosong = (v: unknown): boolean => !String(v ?? '').trim()
const emailSah = (v: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim())
const nipSah = (v: string): boolean => /^\d{18}$/.test(v.replace(/\s/g, ''))

export function galatAkun(akun: AkunAwal, label: string): string[] {
  const g: string[] = []
  if (kosong(akun.nama)) g.push(`${label}: nama lengkap wajib diisi.`)
  if (!nipSah(akun.nip ?? '')) g.push(`${label}: NIP harus 18 digit.`)
  if (!emailSah(akun.email ?? '')) g.push(`${label}: alamat email tidak valid.`)
  if (!/^[a-z0-9._-]{4,}$/.test(akun.username ?? '')) {
    g.push(`${label}: username minimal 4 karakter, huruf kecil, angka, titik, garis bawah, atau tanda hubung.`)
  }
  const sandi = akun.password ?? ''
  if (sandi.length < PANJANG_PASSWORD_MIN || !/[a-zA-Z]/.test(sandi) || !/\d/.test(sandi)) {
    g.push(`${label}: password minimal ${PANJANG_PASSWORD_MIN} karakter dan memuat huruf serta angka.`)
  }
  return g
}

export function galatDaftarAkun(superAdmin: AkunAwal, adminBmd: AkunAwal | null): string[] {
  const g = galatAkun(superAdmin, 'Super Admin')
  if (!adminBmd) return g
  g.push(...galatAkun(adminBmd, 'Admin BMD'))
  if (superAdmin.username && superAdmin.username === adminBmd.username) {
    g.push('Username Admin BMD harus berbeda dari Super Admin.')
  }
  return g
}

export function galatProfil(p: InstansiProfil): string[] {
  const g: string[] = []
  if (!(p.tingkat in TINGKAT_LABEL)) g.push('Tingkat pemerintahan belum dipilih.')
  if (kosong(p.namaDaerah)) g.push('Nama daerah wajib diisi.')
  if (kosong(p.provinsi)) g.push('Provinsi wajib diisi.')
  const duaDigit = (v: string | undefined) => /^\d{2}$/.test((v ?? '').trim())
  if (!duaDigit(p.kodeProvinsi)) g.push('Kode provinsi harus 2 digit.')
  if (p.tingkat !== 'PROVINSI' && !duaDigit(p.kodeKabKota)) g.push('Kode kabupaten/kota harus 2 digit.')
  if (kosong(p.ibuKota)) g.push('Ibu kota atau tempat penandatanganan wajib diisi.')
  if (kosong(p.alamat)) g.push('Alamat kantor wajib diisi.')
  if (kosong(p.telepon)) g.push('Nomor telepon wajib diisi.')
  if (!emailSah(p.email ?? '')) g.push('Email instansi tidak valid.')
  if (p.logo && !/^data:image\/(png|jpeg|webp);base64,/.test(p.logo)) g.push('Logo harus berupa gambar PNG, JPG, atau WEBP.')
  if (p.logo && p.logo.length > UKURAN_LOGO_MAKS * 1.4) g.push('Ukuran logo maksimal 2 MB.')
  return g
}

export function galatPejabat(p: PejabatDaerah): string[] {
  const g: string[] = []
  if (kosong(p.kepalaDaerahNama)) g.push('Nama kepala daerah wajib diisi.')
  if (kosong(p.pengelolaNama)) g.push('Nama Pengelola Barang (Sekretaris Daerah) wajib diisi.')
  if (!nipSah(p.pengelolaNip ?? '')) g.push('NIP Pengelola Barang harus 18 digit.')
  if (kosong(p.penatausahaanNama)) g.push('Nama Pejabat Penatausahaan Barang wajib diisi.')
  if (!nipSah(p.penatausahaanNip ?? '')) g.push('NIP Pejabat Penatausahaan Barang harus 18 digit.')
  return g
}

export function galatTahunAnggaran(tahun: number, sekarang = new Date().getFullYear()): string[] {
  return Number.isInteger(tahun) && Math.abs(tahun - sekarang) <= 1
    ? []
    : [`Tahun anggaran harus antara ${sekarang - 1} dan ${sekarang + 1}.`]
}

import { ApiError } from '$lib/api/errors'
import { TAMPILAN_LOGIN_BAWAAN, galatTampilanLogin, type TampilanLogin } from '$lib/tampilan-login'

/** Disimpan di browser agar tetap tampil setelah data mock dibuat ulang. */
const KUNCI = 'simbmd.tampilan_login'

const baca = (): TampilanLogin => {
  try {
    return { ...TAMPILAN_LOGIN_BAWAAN, ...JSON.parse(localStorage.getItem(KUNCI) ?? '{}') }
  } catch {
    return { ...TAMPILAN_LOGIN_BAWAAN }
  }
}

let tampilan = baca()

export const tampilanLogin = (): TampilanLogin => ({ ...tampilan })

export function simpanTampilanLogin(input: Partial<TampilanLogin>): TampilanLogin {
  const baru: TampilanLogin = {
    logo: input.logo || null,
    latar: input.latar || null,
    judul: String(input.judul ?? '').trim(),
    deskripsi: String(input.deskripsi ?? '').trim(),
  }
  const galat = galatTampilanLogin(baru)
  if (galat.length) throw new ApiError({ status: 400, title: 'Data belum valid', detail: galat.join(' ') })
  try {
    localStorage.setItem(KUNCI, JSON.stringify(baru))
  } catch (err) {
    if ((err as Error).name === 'QuotaExceededError') {
      throw new ApiError({ status: 413, title: 'Gambar terlalu besar', detail: 'Penyimpanan browser penuh. Pilih gambar yang lebih kecil.' })
    }
  }
  tampilan = baru
  return tampilanLogin()
}

export function hapusTampilanLogin(): void {
  tampilan = { ...TAMPILAN_LOGIN_BAWAAN }
  try {
    localStorage.removeItem(KUNCI)
  } catch {
    /* noop */
  }
}

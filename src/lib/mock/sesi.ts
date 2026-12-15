/** Token mock dan pencabutannya. Server asli menyimpan daftar sesi atau versi token per akun. */
import type { AlasanSesi } from '../sesi'

interface Akun {
  id: string
  username: string
  aktif?: boolean
}

const dicabut = new Map<string, { waktu: number; alasan: AlasanSesi }>()

export function buatToken(akun: Akun, kini = Date.now()): string {
  const isi = btoa(JSON.stringify({ sub: akun.username, uid: akun.id, iat: kini, exp: kini + 3600_000 }))
  return `mock.${isi}.signature`
}

export function cabutSesi(idAkun: string, alasan: AlasanSesi, kini = Date.now()): void {
  dicabut.set(idAkun, { waktu: kini, alasan })
}

/** null berarti sesi masih berlaku. */
export function alasanSesiDitolak(token: string, akun: Akun[]): AlasanSesi | null {
  try {
    const { sub, uid, iat } = JSON.parse(atob(token.split('.')[1] ?? ''))
    const pemilik = akun.find((a) => a.id === uid)
    if (!pemilik) return 'SESI_BERAKHIR'
    if (pemilik.aktif === false) return 'SESI_AKUN_NONAKTIF'
    const cabut = dicabut.get(pemilik.id)
    // Dicabut tetap berlaku setelah akun diaktifkan lagi: sesi lama tidak hidup kembali.
    if (cabut && !(iat > cabut.waktu)) return cabut.alasan
    return pemilik.username === sub ? null : 'SESI_USERNAME_DIUBAH'
  } catch {
    return 'SESI_BERAKHIR'
  }
}

export function pemilikSesi<T extends Akun>(token: string, akun: T[]): T | null {
  if (alasanSesiDitolak(token, akun)) return null
  const { uid } = JSON.parse(atob(token.split('.')[1]))
  return akun.find((a) => a.id === uid) ?? null
}

/** Satu-satunya endpoint yang dilayani tanpa token. */
const PUBLIK = new Set([
  'GET /health',
  'GET /actuator/health',
  'GET /meta',
  'GET /setup/status',
  'POST /setup/verifikasi-kode',
  'POST /setup',
  'POST /auth/login',
  'POST /auth/refresh',
  'POST /auth/logout',
  'GET /settings/login',
])

export const endpointPublik = (method: string, path: string): boolean => PUBLIK.has(`${method} ${path}`)

/** Mock setup awal. Server asli wajib membuat kode aktivasi sekali pakai dan mengunci endpoint setelah selesai. */
import { config } from '$lib/config'
import { ApiError } from '$lib/api/errors'
import { KIB_PEMELIHARAAN, galatMatriks } from '$lib/pemeliharaan'
import {
  galatDaftarAkun,
  galatPasswordBaru,
  galatPejabat,
  galatProfil,
  galatTahunAnggaran,
  type AkunAwal,
  type PengaturanInstansi,
  type SetupStatus,
} from '$lib/setup'
import type { SetupRequest } from '$lib/api'
import type { UserRole } from '$lib/types'
import {
  assets, disposals, fundingSources, komptabilitasConfig, locations, maintenances, mutations,
  opnameSessions, procurements, rkbmds, roomInventories, skpdList, userPasswords, users, utilizations,
} from './db'
import { galatImpor } from '$lib/impor'
import { tambahSkpd } from './impor'
import { cabutSesi } from './sesi'
import { canResetPassword } from '$lib/user-management-permissions'

export const KODE_AKTIVASI_MOCK = 'SIMBMD-AKTIVASI'

const demo: PengaturanInstansi = {
  instansi: {
    tingkat: 'KABUPATEN',
    namaDaerah: 'Sejahtera',
    provinsi: 'Jawa Barat',
    ibuKota: 'Sejahtera',
    alamat: 'Jalan Merdeka Nomor 10, Kecamatan Kota',
    kodePos: '40115',
    telepon: '(022) 87654321',
    email: 'aset@sejahterakab.go.id',
    logo: null,
  },
  pejabat: {
    kepalaDaerahNama: '',
    pengelolaNama: '',
    pengelolaNip: '',
    penatausahaanNama: '',
    penatausahaanNip: '',
  },
  tahunAnggaran: config.tahunAnggaran,
}

let pengaturan: PengaturanInstansi | null = config.mockSetup ? null : demo

/** Username yang masih memakai password sementara. */
export const harusGanti = new Set<string>()

export function mockGantiPassword(username: string, payload: Record<string, unknown>): undefined {
  const lama = String(payload.passwordLama ?? '')
  const baru = String(payload.passwordBaru ?? '')
  if (userPasswords[username] !== lama) throw tolak(400, 'Password salah', 'Password sementara tidak sesuai.')
  const galat = galatPasswordBaru(lama, baru, baru)
  if (galat) throw tolak(400, 'Password baru tidak valid', galat)
  userPasswords[username] = baru
  harusGanti.delete(username)
  return undefined
}

export function mockResetPassword(id: string, pelaku: { id: string; role: UserRole }): { passwordSementara: string } {
  const user = users.find((u) => u.id === id)
  if (!user) throw tolak(404, 'Pengguna tidak ditemukan')
  if (!canResetPassword(pelaku.role, user.role, user.id === pelaku.id)) {
    throw tolak(403, 'Tidak berwenang', 'Anda tidak dapat mereset password akun ini.')
  }
  const acak = Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join('').slice(0, 12)
  const passwordSementara = `Sb7-${acak}`
  userPasswords[user.username] = passwordSementara
  harusGanti.add(user.username)
  cabutSesi(user.id, 'SESI_PASSWORD_DIRESET')
  return { passwordSementara }
}

// Instalasi baru dimulai tanpa akun maupun data contoh; kodefikasi barang tetap tersedia.
if (config.mockSetup) {
  for (const daftar of [
    users, skpdList, locations, fundingSources, assets, mutations, rkbmds, procurements,
    utilizations, maintenances, disposals, roomInventories, opnameSessions,
  ] as unknown[][]) daftar.splice(0)
  for (const username of Object.keys(userPasswords)) delete userPasswords[username]
}

const status = (): SetupStatus => ({
  selesai: pengaturan !== null,
  instansi: pengaturan ? { ...pengaturan.instansi } : null,
  tahunAnggaran: pengaturan?.tahunAnggaran ?? null,
})

const tolak = (kode: number, title: string, detail?: string) => new ApiError({ status: kode, title, detail })

const periksa = (galat: string[]) => {
  if (galat.length) throw tolak(400, 'Data belum valid', galat.join(' '))
}

const periksaKode = (kode: unknown) => {
  if (pengaturan) throw tolak(409, 'Setup sudah selesai', 'Aplikasi ini sudah dikonfigurasi.')
  if (String(kode ?? '').trim() !== KODE_AKTIVASI_MOCK) {
    throw tolak(403, 'Kode aktivasi salah', 'Kode aktivasi tidak sesuai. Minta kode yang benar kepada pengelola server.')
  }
}

const periksaPengaturan = (p: PengaturanInstansi) =>
  periksa([...galatProfil(p.instansi), ...galatPejabat(p.pejabat), ...galatTahunAnggaran(p.tahunAnggaran)])

const buatAkun = (akun: AkunAwal, role: UserRole) => {
  users.push({
    id: `usr-${role.toLowerCase()}`,
    nama: akun.nama.trim(),
    nip: akun.nip.replace(/\s/g, ''),
    username: akun.username,
    email: akun.email.trim(),
    role,
    skpdNama: '',
    aktif: true,
  })
  userPasswords[akun.username] = akun.password
}

export function mockSetupRequest(method: string, path: string, payload: Record<string, unknown>, role: UserRole | null): unknown {
  if (path === '/setup/status' && method === 'GET') return status()

  if (path === '/setup/verifikasi-kode' && method === 'POST') {
    periksaKode(payload.kodeAktivasi)
    return undefined
  }

  if (path === '/setup' && method === 'POST') {
    const input = payload as unknown as SetupRequest
    periksaKode(input.kodeAktivasi)
    periksa(galatDaftarAkun(input.superAdmin, input.adminBmd))
    periksaPengaturan(input)
    const barisSkpd = (input.skpd ?? []).map((s) => ({ ...s }) as Record<string, string>)
    periksa(galatImpor('skpd', barisSkpd))
    const k = input.komptabilitas
    if (!(k?.ambangNilai >= 0)) throw tolak(400, 'Ambang nilai tidak valid')
    for (const kib of KIB_PEMELIHARAAN) {
      const galat = galatMatriks(k.pemeliharaanMatriks[kib])
      if (galat) throw tolak(400, `Matriks pemeliharaan KIB ${kib}: ${galat}`)
    }

    // Semua validasi lolos sebelum ada yang diubah.
    komptabilitasConfig.ambangNilai = Math.round(k.ambangNilai)
    komptabilitasConfig.aturan = { ...k.aturan }
    komptabilitasConfig.pemeliharaanMatriks = structuredClone(k.pemeliharaanMatriks)
    buatAkun(input.superAdmin, 'SUPER_ADMIN')
    if (input.adminBmd) {
      // Password-nya dipilih orang lain, jadi pemilik akun wajib menggantinya.
      buatAkun(input.adminBmd, 'ADMIN_BMD')
      harusGanti.add(input.adminBmd.username)
    }
    input.skpd.forEach(tambahSkpd)
    pengaturan = structuredClone({ instansi: input.instansi, pejabat: input.pejabat, tahunAnggaran: input.tahunAnggaran })
    return status()
  }

  if (path === '/settings/instansi') {
    if (!pengaturan) throw tolak(409, 'Setup belum selesai')
    if (method === 'GET') return structuredClone(pengaturan)
    if (role !== 'SUPER_ADMIN' && role !== 'ADMIN_BMD') {
      throw tolak(403, 'Tidak berwenang', 'Hanya Super Admin dan Admin BMD yang dapat mengubah identitas instansi.')
    }
    const input = payload as unknown as PengaturanInstansi
    periksaPengaturan(input)
    pengaturan = structuredClone({ instansi: input.instansi, pejabat: input.pejabat, tahunAnggaran: input.tahunAnggaran })
    return structuredClone(pengaturan)
  }

  throw tolak(404, 'Endpoint tidak ditemukan')
}

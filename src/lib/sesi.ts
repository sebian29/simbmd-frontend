/** Alasan sesi diakhiri server (`code` pada respons 401) dan kalimat untuk halaman masuk. */

export type AlasanSesi =
  | 'SESI_PASSWORD_DIRESET'
  | 'SESI_AKUN_NONAKTIF'
  | 'SESI_USERNAME_DIUBAH'
  | 'SESI_BERAKHIR'

const PESAN: Record<AlasanSesi, string> = {
  SESI_PASSWORD_DIRESET: 'Anda dikeluarkan karena password akun direset administrator. Masuk dengan password sementara.',
  SESI_AKUN_NONAKTIF: 'Anda dikeluarkan karena akun dinonaktifkan. Hubungi administrator.',
  SESI_USERNAME_DIUBAH: 'Anda dikeluarkan karena username diubah administrator. Masuk dengan username baru.',
  SESI_BERAKHIR: 'Sesi Anda telah berakhir. Silakan masuk kembali.',
}

export const pesanSesi = (code?: string): string => PESAN[code as AlasanSesi] ?? PESAN.SESI_BERAKHIR

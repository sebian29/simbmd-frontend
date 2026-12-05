import type { UserRole } from './types'

export const canManageUsers = (role: UserRole | string | null | undefined): boolean =>
  role === 'SUPER_ADMIN' || role === 'ADMIN_BMD'

export const canAssignUserRole = (
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string,
): boolean =>
  canManageUsers(actorRole) && (targetRole !== 'SUPER_ADMIN' || actorRole === 'SUPER_ADMIN')

/** Password sendiri diganti, bukan direset. Akun Super Admin hanya bisa direset Super Admin. */
export const canResetPassword = (
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string,
  isSelf: boolean,
): boolean => !isSelf && canAssignUserRole(actorRole, targetRole)

/** Syarat untuk setiap penulisan data pengguna. `peranDiberikan` diisi bila peran ikut ditetapkan. */
export const alasanTolakKelola = (
  actorRole: UserRole | string | null | undefined,
  peranDiberikan?: UserRole | string,
): string => {
  if (!canManageUsers(actorRole)) return 'Hanya Super Admin dan Admin BMD yang boleh mengelola pengguna.'
  return peranDiberikan !== undefined && !canAssignUserRole(actorRole, peranDiberikan)
    ? 'Peran Super Admin hanya bisa diberikan oleh Super Admin.'
    : ''
}

/** Akun Super Admin hanya boleh diubah atau dihapus Super Admin. */
export const alasanTolakSentuh = (
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string,
): string =>
  targetRole === 'SUPER_ADMIN' && actorRole !== 'SUPER_ADMIN'
    ? 'Akun Super Admin hanya bisa diubah atau dihapus oleh Super Admin.'
    : ''

export const alasanTolakHapus = (
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string,
  isSelf: boolean,
): string => {
  if (isSelf) return 'Anda tidak bisa menghapus akun sendiri.'
  return alasanTolakSentuh(actorRole, targetRole)
}

/** Alasan penolakan menonaktifkan akun, atau string kosong bila diizinkan. */
export const alasanTolakNonaktif = (
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string,
  isSelf: boolean,
): string => {
  if (isSelf) return 'Anda tidak bisa menonaktifkan akun sendiri.'
  if (canAssignUserRole(actorRole, targetRole)) return ''
  return targetRole === 'SUPER_ADMIN'
    ? 'Akun Super Admin hanya bisa dinonaktifkan oleh Super Admin.'
    : 'Peran Anda tidak berhak menonaktifkan akun.'
}

export const canDeleteUser = (
  actorRole: UserRole | string | null | undefined,
  targetRole: UserRole | string,
  isSelf: boolean,
): boolean =>
  canManageUsers(actorRole) && !isSelf && (targetRole !== 'SUPER_ADMIN' || actorRole === 'SUPER_ADMIN')

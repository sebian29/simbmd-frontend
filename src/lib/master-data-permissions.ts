export const canAddMasterData = (role: string | null | undefined): boolean =>
  role === 'SUPER_ADMIN' || role === 'ADMIN_BMD'

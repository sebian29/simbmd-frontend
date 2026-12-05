import type { IconName } from '$lib/components/icons'
import type {
  UserRole,
  WorkflowAction,
  WorkflowFields,
  WorkflowHistoryEntry,
  WorkflowItem,
  WorkflowModule,
  WorkflowStatus,
} from '$lib/types'
import { WORKFLOW_STATUS_LABEL } from '$lib/types'
import { formatDate, formatNumber, formatRupiah } from '$lib/utils/format'

export interface WorkflowModuleMeta {
  label: string
  longLabel: string
  path: string
  collection: string
  icon: IconName
}

export const WORKFLOW_MODULES: Record<WorkflowModule, WorkflowModuleMeta> = {
  RKBMD: {
    label: 'RKBMD',
    longLabel: 'Perencanaan Kebutuhan BMD',
    path: '/perencanaan',
    collection: 'rkbmds',
    icon: 'clipboard',
  },
  PENGADAAN: {
    label: 'Pengadaan',
    longLabel: 'Pengadaan Barang/Jasa',
    path: '/pengadaan',
    collection: 'procurements',
    icon: 'cart',
  },
  PEMANFAATAN: {
    label: 'Pemanfaatan',
    longLabel: 'Pemanfaatan BMD',
    path: '/pemanfaatan',
    collection: 'utilizations',
    icon: 'handshake',
  },
  PEMELIHARAAN: {
    label: 'Pemeliharaan',
    longLabel: 'Pemeliharaan BMD',
    path: '/pemeliharaan',
    collection: 'maintenances',
    icon: 'wrench',
  },
  PENGHAPUSAN: {
    label: 'Penghapusan',
    longLabel: 'Penghapusan & Pemusnahan BMD',
    path: '/penghapusan',
    collection: 'disposals',
    icon: 'trash',
  },
}

export const WORKFLOW_MODULE_ORDER: WorkflowModule[] = [
  'RKBMD',
  'PENGADAAN',
  'PEMANFAATAN',
  'PEMELIHARAAN',
  'PENGHAPUSAN',
]

export const WORKFLOW_STATUS_ORDER: WorkflowStatus[] = [
  'DRAFT',
  'DIAJUKAN',
  'DIVERIFIKASI',
  'DISETUJUI',
  'SELESAI',
  'DITOLAK',
]

/** Bentuk minimum yang dipakai helper alur kerja untuk semua modul. */
export interface WorkflowSource extends WorkflowFields {
  id: string
  nomor: string
  status?: string
  workflowStatus?: WorkflowStatus
  skpdNama?: string
  namaBarang?: string
  paket?: string
  objek?: string
  asetNama?: string
  keterangan?: string
  kib?: string
  jenis?: string
  cara?: string
  bentuk?: string
  metode?: string
  pelaksana?: string
  mitra?: string
  penyedia?: string
  kodeRegister?: string
  alasan?: string
  catatan?: string
  prioritas?: string
  tahunAnggaran?: number
  sumberDana?: string
  jumlah?: number
  satuan?: string
  estimasiBiaya?: number
  nilaiKontrak?: number
  nilai?: number
  biaya?: number
  nilaiBuku?: number
  tanggalUsulan?: string
  mulai?: string
  selesai?: string
  periodeMulai?: string
  periodeSelesai?: string
  tanggalMulai?: string
  tanggalSelesai?: string
}

export interface WorkflowActionMeta {
  label: string
  description: string
  confirmTitle: string
  icon: IconName
  tone: 'primary' | 'soft' | 'danger'
  requiresNote: boolean
}

export const WORKFLOW_ACTIONS: Record<WorkflowAction, WorkflowActionMeta> = {
  AJUKAN: {
    label: 'Ajukan',
    description: 'Kirim dokumen ke Pengelola Barang untuk diverifikasi.',
    confirmTitle: 'Ajukan dokumen?',
    icon: 'upload',
    tone: 'primary',
    requiresNote: false,
  },
  VERIFIKASI: {
    label: 'Verifikasi',
    description: 'Nyatakan dokumen lengkap dan lanjutkan ke tahap persetujuan.',
    confirmTitle: 'Verifikasi dokumen?',
    icon: 'checkCircle',
    tone: 'soft',
    requiresNote: false,
  },
  SETUJUI: {
    label: 'Setujui',
    description: 'Setujui dokumen agar dapat dilaksanakan.',
    confirmTitle: 'Setujui dokumen?',
    icon: 'check',
    tone: 'primary',
    requiresNote: false,
  },
  TOLAK: {
    label: 'Tolak',
    description: 'Kembalikan dokumen dengan alasan penolakan.',
    confirmTitle: 'Tolak dokumen?',
    icon: 'xCircle',
    tone: 'danger',
    requiresNote: true,
  },
  SELESAIKAN: {
    label: 'Selesaikan',
    description: 'Tandai pelaksanaan selesai dan arsipkan dokumen.',
    confirmTitle: 'Selesaikan alur kerja?',
    icon: 'checkCircle',
    tone: 'primary',
    requiresNote: false,
  },
}

const ACTION_FLOW: Record<
  WorkflowAction,
  { from: WorkflowStatus[]; to: WorkflowStatus; roles: UserRole[] }
> = {
  AJUKAN: {
    from: ['DRAFT'],
    to: 'DIAJUKAN',
    roles: ['PENGURUS_BARANG', 'PENYIMPAN_BARANG', 'ADMIN_BMD', 'SUPER_ADMIN'],
  },
  VERIFIKASI: {
    from: ['DIAJUKAN'],
    to: 'DIVERIFIKASI',
    roles: ['ADMIN_BMD', 'SUPER_ADMIN'],
  },
  SETUJUI: {
    from: ['DIVERIFIKASI'],
    to: 'DISETUJUI',
    roles: ['KEPALA_SKPD', 'ADMIN_BMD', 'SUPER_ADMIN'],
  },
  TOLAK: {
    from: ['DIAJUKAN', 'DIVERIFIKASI'],
    to: 'DITOLAK',
    roles: ['KEPALA_SKPD', 'ADMIN_BMD', 'SUPER_ADMIN'],
  },
  SELESAIKAN: {
    from: ['DISETUJUI'],
    to: 'SELESAI',
    roles: ['PENGURUS_BARANG', 'PENYIMPAN_BARANG', 'ADMIN_BMD', 'SUPER_ADMIN'],
  },
}

/** Modul yang persetujuannya melekat pada kewenangan Pengelola Barang. */
const PENGELOLA_APPROVAL: WorkflowModule[] = ['PEMANFAATAN', 'PENGHAPUSAN']

const normalizeName = (value?: string): string =>
  (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ')

export function workflowStatusOf(item: WorkflowSource): WorkflowStatus {
  return (item.workflowStatus ?? item.status ?? 'DRAFT') as WorkflowStatus
}

export function assignWorkflowStatus(
  module: WorkflowModule,
  item: WorkflowSource,
  status: WorkflowStatus,
): void {
  if (module === 'PENGADAAN' || module === 'PEMANFAATAN' || module === 'PEMELIHARAAN') {
    item.workflowStatus = status
  } else {
    item.status = status
  }
}

export function workspaceScopeMatches(
  role: UserRole | null | undefined,
  recordSkpd?: string,
  userSkpd?: string,
): boolean {
  if (!role) return false
  if (role === 'SUPER_ADMIN' || role === 'ADMIN_BMD' || role === 'AUDITOR' || role === 'VIEWER') {
    return true
  }
  if (!recordSkpd || !userSkpd) return true
  return normalizeName(recordSkpd) === normalizeName(userSkpd)
}

export function allowedActions(
  role: UserRole | null | undefined,
  params: {
    module: WorkflowModule
    status: WorkflowStatus
    recordSkpd?: string
    userSkpd?: string
  },
): WorkflowAction[] {
  if (!role) return []
  const actions: WorkflowAction[] = []

  for (const action of Object.keys(ACTION_FLOW) as WorkflowAction[]) {
    const flow = ACTION_FLOW[action]
    if (!flow.from.includes(params.status)) continue
    if (!flow.roles.includes(role)) continue
    if (
      PENGELOLA_APPROVAL.includes(params.module) &&
      (action === 'SETUJUI' || action === 'TOLAK') &&
      role === 'KEPALA_SKPD'
    ) {
      continue
    }
    if (!workspaceScopeMatches(role, params.recordSkpd, params.userSkpd)) continue
    actions.push(action)
  }

  return actions
}

export function canTransition(
  role: UserRole | null | undefined,
  params: {
    module: WorkflowModule
    status: WorkflowStatus
    action: WorkflowAction
    recordSkpd?: string
    userSkpd?: string
  },
): boolean {
  return allowedActions(role, params).includes(params.action)
}

export function transitionTarget(action: WorkflowAction): WorkflowStatus {
  return ACTION_FLOW[action].to
}

export function transitionNoteRequired(action: WorkflowAction): boolean {
  return WORKFLOW_ACTIONS[action].requiresNote
}

export function createHistoryEntry(params: {
  action: WorkflowAction | 'BUAT'
  from: WorkflowStatus | null
  to: WorkflowStatus
  oleh: string
  role: UserRole
  catatan?: string
  at?: string
}): WorkflowHistoryEntry {
  return {
    id: `wf-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    at: params.at ?? new Date().toISOString(),
    oleh: params.oleh,
    role: params.role,
    aksi: params.action,
    dari: params.from,
    ke: params.to,
    catatan: params.catatan?.trim() || undefined,
  }
}

export function workflowStatusLabel(status: WorkflowStatus): string {
  return WORKFLOW_STATUS_LABEL[status]
}

export function workflowModuleLabel(module: WorkflowModule): string {
  return WORKFLOW_MODULES[module].label
}

export function workflowStageIndex(status: WorkflowStatus): number {
  switch (status) {
    case 'DRAFT':
      return 0
    case 'DIAJUKAN':
      return 1
    case 'DIVERIFIKASI':
      return 2
    case 'DISETUJUI':
      return 3
    case 'SELESAI':
      return 4
    case 'DITOLAK':
      return 2
  }
}

function judulOf(module: WorkflowModule, item: WorkflowSource): string {
  switch (module) {
    case 'RKBMD':
      return item.namaBarang ?? 'Usulan RKBMD'
    case 'PENGADAAN':
      return item.paket ?? 'Paket pengadaan'
    case 'PEMANFAATAN':
      return item.objek ?? 'Perjanjian pemanfaatan'
    case 'PEMELIHARAAN':
      return item.asetNama ?? 'Pekerjaan pemeliharaan'
    case 'PENGHAPUSAN':
      return item.asetNama ?? 'Usulan penghapusan'
  }
}

function nilaiOf(module: WorkflowModule, item: WorkflowSource): number | undefined {
  switch (module) {
    case 'RKBMD':
      return item.estimasiBiaya
    case 'PENGADAAN':
      return item.nilaiKontrak
    case 'PEMANFAATAN':
      return item.nilai
    case 'PEMELIHARAAN':
      return item.biaya
    case 'PENGHAPUSAN':
      return item.nilaiBuku
  }
}

function detailOf(module: WorkflowModule, item: WorkflowSource): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = []
  const push = (label: string, value?: string | null) => {
    if (value) rows.push({ label, value })
  }

  push('Unit / SKPD', item.skpdNama)
  switch (module) {
    case 'RKBMD':
      push('Jenis kebutuhan', item.jenis)
      push('Jumlah', item.jumlah !== undefined ? `${formatNumber(item.jumlah)} ${item.satuan ?? ''}`.trim() : undefined)
      push('Estimasi biaya', item.estimasiBiaya !== undefined ? formatRupiah(item.estimasiBiaya) : undefined)
      push('Prioritas', item.prioritas)
      push('Sumber dana', item.sumberDana)
      push('Tahun anggaran', item.tahunAnggaran ? String(item.tahunAnggaran) : undefined)
      break
    case 'PENGADAAN':
      push('Metode', item.metode)
      push('Nilai kontrak', item.nilaiKontrak !== undefined ? formatRupiah(item.nilaiKontrak) : undefined)
      push('Penyedia', item.penyedia)
      push('Target selesai', item.selesai ? formatDate(item.selesai) : undefined)
      break
    case 'PEMANFAATAN':
      push('Bentuk', item.bentuk)
      push('Mitra', item.mitra)
      push('Nilai perjanjian', item.nilai !== undefined ? formatRupiah(item.nilai) : undefined)
      push(
        'Periode',
        item.periodeMulai && item.periodeSelesai
          ? `${formatDate(item.periodeMulai)} s.d. ${formatDate(item.periodeSelesai)}`
          : undefined,
      )
      break
    case 'PEMELIHARAAN':
      push('Aset', item.asetNama)
      push('Kode register', item.kodeRegister)
      push('Jenis pekerjaan', item.jenis)
      push('Pelaksana', item.pelaksana)
      push('Biaya', item.biaya !== undefined ? formatRupiah(item.biaya) : undefined)
      push('Jadwal mulai', item.tanggalMulai ? formatDate(item.tanggalMulai) : undefined)
      break
    case 'PENGHAPUSAN':
      push('Aset', item.asetNama)
      push('Kode register', item.kodeRegister)
      push('Cara penghapusan', item.cara)
      push('Nilai buku', item.nilaiBuku !== undefined ? formatRupiah(item.nilaiBuku) : undefined)
      push('Alasan', item.alasan)
      break
  }

  return rows
}

export function normalizeWorkflowItem(
  module: WorkflowModule,
  item: WorkflowSource,
): WorkflowItem {
  const status = workflowStatusOf(item)
  return {
    module,
    id: item.id,
    nomor: item.nomor,
    judul: judulOf(module, item),
    keterangan: item.keterangan ?? item.catatan,
    skpdNama: item.skpdNama,
    nilai: nilaiOf(module, item),
    status,
    diajukanOleh: item.diajukanOleh,
    diajukanPada:
      item.diajukanPada ??
      item.tanggalUsulan ??
      item.mulai ??
      item.periodeMulai ??
      item.tanggalMulai,
    diperbaruiPada: item.disetujuiPada ?? item.diajukanPada,
    catatanWorkflow: item.catatanWorkflow,
    history: [...(item.workflowHistory ?? [])].sort(
      (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
    ),
    detail: detailOf(module, item),
  }
}

export function workflowActionTitle(action: WorkflowAction): string {
  return WORKFLOW_ACTIONS[action].label
}

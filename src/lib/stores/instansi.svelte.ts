import { api } from '$lib/api'
import { runtime } from '$lib/config'
import { namaPemerintah, type InstansiProfil, type SetupStatus } from '$lib/setup'

class InstansiStore {
  siap = $state(false)
  selesai = $state(true)
  profil = $state<InstansiProfil | null>(null)
  tahunAnggaran = $state<number | null>(null)
  galat = $state('')

  get nama(): string {
    return this.profil ? namaPemerintah(this.profil) : runtime.instansiBawaan
  }

  async muat(): Promise<void> {
    this.galat = ''
    try {
      this.terapkan(await api.setup.status())
      this.siap = true
    } catch (err) {
      this.galat = (err as { messageForUser?: string }).messageForUser ?? 'Status aplikasi tidak dapat dimuat.'
    }
  }

  terapkan(status: SetupStatus): void {
    this.selesai = status.selesai
    this.profil = status.instansi
    this.tahunAnggaran = status.tahunAnggaran
    runtime.instansi = status.instansi ? namaPemerintah(status.instansi) : null
    runtime.tahunAnggaran = status.tahunAnggaran
  }
}

export const instansi = new InstansiStore()

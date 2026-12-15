import type { ModulTur } from '$lib/bantuan'

/** Tutorial yang sedang berjalan; digambar oleh TurPanduan di kerangka aplikasi. */
class TurStore {
  modul = $state<ModulTur | null>(null)
  langkah = $state(0)

  mulai(modul: ModulTur): void {
    this.langkah = 0
    this.modul = modul
  }

  selesai(): void {
    this.modul = null
  }
}

export const tur = new TurStore()

import { matriksBawaan } from '../pemeliharaan.ts'
import type { KibCode, Komptabilitas, KomptabilitasConfig, NilaiKomponen } from '$lib/types'
import { NILAI_KOMPONEN_KEYS } from '$lib/types'

export const KOMPONEN_NOL: NilaiKomponen = {
  hargaBeli: 0,
  pengiriman: 0,
  penyiapan: 0,
  pengujian: 0,
  profesional: 0,
  administrasi: 0,
  lainnya: 0,
}

export const DEFAULT_KOMPTABILITAS_CONFIG: KomptabilitasConfig = {
  ambangNilai: 1_000_000,
  aturan: {
    A: 'OTOMATIS',
    B: 'OTOMATIS',
    C: 'OTOMATIS',
    D: 'OTOMATIS',
    E: 'OTOMATIS',
    F: 'OTOMATIS',
    G: 'OTOMATIS',
  },
  diperbaruiPada: '',
  diperbaruiOleh: 'Sistem',
  pemeliharaanMatriks: matriksBawaan(),
}

export const cloneKomptabilitasConfig = (config: KomptabilitasConfig): KomptabilitasConfig => ({
  ...config,
  aturan: { ...config.aturan },
  pemeliharaanMatriks: structuredClone(config.pemeliharaanMatriks),
})

export const hitungNilaiPerolehan = (komponen: NilaiKomponen): number =>
  NILAI_KOMPONEN_KEYS.reduce((total, key) => total + (Number(komponen[key]) || 0), 0)

export const klasifikasiKomptabilitas = (
  kib: KibCode,
  nilai: number,
  config: KomptabilitasConfig = DEFAULT_KOMPTABILITAS_CONFIG,
): Komptabilitas => {
  const mode = config.aturan[kib] ?? 'OTOMATIS'
  if (mode !== 'OTOMATIS') return mode
  return nilai >= config.ambangNilai ? 'INTRAKOMPTABEL' : 'EKSTRAKOMPTABEL'
}

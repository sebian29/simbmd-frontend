import { ApiError } from '$lib/api/errors'
import { BATCH_ASET, MAKS_BATCH_ASET, barisKeAset, bolehImporAset, siapkanRujukan } from '$lib/impor-aset'
import type { BarisImpor } from '$lib/impor'
import { terikatSkpd } from '$lib/opname'
import type { AuthUser } from '$lib/types'
import { kodefikasiBarang, locations, skpdList } from './db'

export interface GalatBaris {
  indeks: number
  pesan: string
}

/** Baris yang sah langsung dicatat; yang ditolak dikembalikan beserta alasannya. */
export function mockImporAset(
  payload: Record<string, unknown>,
  user: AuthUser,
  catat: (data: Record<string, unknown>) => void,
): { ditambahkan: number; galat: GalatBaris[] } {
  if (!bolehImporAset(user.role)) throw new ApiError({ status: 403, title: 'Anda tidak berwenang mengimpor data aset' })
  const baris = payload.baris as BarisImpor[] | undefined
  if (!Array.isArray(baris) || !baris.length || baris.length > MAKS_BATCH_ASET) {
    throw new ApiError({ status: 400, title: `Kirim 1 sampai ${MAKS_BATCH_ASET} baris per permintaan (disarankan ${BATCH_ASET})` })
  }
  const d = new Date()
  const rujukan = siapkanRujukan({
    skpd: skpdList,
    lokasi: locations,
    kodefikasi: kodefikasiBarang,
    skpdWajib: terikatSkpd(user.role) ? user.skpdNama : undefined,
    hariIni: new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10),
  })
  let ditambahkan = 0
  const galat: GalatBaris[] = []
  baris.forEach((b, indeks) => {
    const hasil = barisKeAset(b, rujukan)
    if (hasil.galat !== undefined) {
      galat.push({ indeks, pesan: hasil.galat })
      return
    }
    catat(hasil.aset as Record<string, unknown>)
    ditambahkan++
  })
  return { ditambahkan, galat }
}

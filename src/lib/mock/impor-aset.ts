import { ApiError } from '$lib/api/errors'
import { BATCH_ASET, MAKS_BATCH_ASET, barisKeAset, bolehImporAset, kunciAset, siapkanRujukan } from '$lib/impor-aset'
import type { BarisImpor } from '$lib/impor'
import { terikatSkpd } from '$lib/opname'
import type { Asset, AuthUser } from '$lib/types'
import { kodefikasiBarang, locations, skpdList } from './db'

export interface GalatBaris {
  indeks: number
  pesan: string
}

/** Baris yang sah langsung dicatat; yang ditolak dikembalikan beserta alasannya. */
export function mockImporAset(
  payload: Record<string, unknown>,
  user: AuthUser,
  terdaftar: readonly Asset[],
  catat: (data: Record<string, unknown>) => Asset,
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
  const imporId = String(payload.imporId ?? '')
  const awal = Number(payload.awal) || 0
  // Baris kembar dalam satu berkas boleh diterima, tetapi yang sudah terdaftar sebelumnya tetap ditolak.
  const izinkanKembar = payload.izinkanKembar === true
  const ada = new Map<string, Asset>()
  for (const a of terdaftar) if (!(izinkanKembar && imporId && a.imporId === imporId)) ada.set(kunciAset(a), a)

  let ditambahkan = 0
  const galat: GalatBaris[] = []
  baris.forEach((b, indeks) => {
    const hasil = barisKeAset(b, rujukan)
    if (hasil.galat !== undefined) {
      galat.push({ indeks, pesan: hasil.galat })
      return
    }
    const kunci = kunciAset({ ...hasil.aset, nilaiPerolehan: hasil.aset.komponenNilai?.hargaBeli })
    const sama = ada.get(kunci)
    if (sama) {
      const pesan = imporId && sama.imporId === imporId
        ? `Duplikat: isinya sama dengan baris ${sama.imporBaris} berkas ini.`
        : `Duplikat: sudah terdaftar sebagai "${sama.nama}" (${sama.kodeRegister}).`
      galat.push({ indeks, pesan })
      return
    }
    const aset = catat(hasil.aset as Record<string, unknown>)
    aset.imporId = imporId || undefined
    aset.imporBaris = awal + indeks + 2
    if (!izinkanKembar) ada.set(kunci, aset)
    ditambahkan++
  })
  return { ditambahkan, galat }
}

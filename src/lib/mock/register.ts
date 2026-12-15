/** Penomoran kode register pada mock. NIBAR adalah kode register saat perolehan awal; hanya koreksi kode unit pada master yang mengubahnya. */
import { kodeBarangLengkap, kodeLokasi, susunRegister, uraiRegister, type BagianKodeLokasi } from '$lib/kode-register'
import { susunKodeLabel } from '$lib/kode-label'
import type { Asset, KibCode, Location, Skpd } from '$lib/types'

/** Kode daerah contoh. Diganti saat profil instansi disimpan. */
export const wilayah: Pick<BagianKodeLokasi, 'tingkat' | 'kodeProvinsi' | 'kodeKabKota'> = {
  tingkat: 'KABUPATEN',
  kodeProvinsi: '32',
  kodeKabKota: '99',
}

export type DataRegister = Pick<Asset, 'komptabilitas' | 'tanggalPerolehan' | 'kodeRekening' | 'golongan'>

/** Nomor urut terakhir per unit (pengguna, kuasa, sub kuasa) dan kode barang. */
const terakhir = new Map<string, number>()

const kunciUrut = (lokasi: string, barang: string) => `${lokasi.slice(AWAL_UNIT)}/${barang}`

/** Panjang "status.intra.prov.kab." sebelum kode pengguna. */
const AWAL_UNIT = 12

// Kode lokasi dan kode barang berulang pada ratusan ribu aset, jadi disusun sekali saja.
const kodeTersimpan = new Map<string, string>()
const sekali = (kunci: string, buat: () => string): string => {
  let nilai = kodeTersimpan.get(kunci)
  if (nilai === undefined) kodeTersimpan.set(kunci, (nilai = buat()))
  return nilai
}

const bagian = (aset: DataRegister, skpd: Skpd, lokasi: Location | undefined) => {
  const unit = { kodePengguna: skpd.kode, kodeKuasa: lokasi?.kodeKuasa, kodeSubKuasa: lokasi?.kodeSubKuasa }
  const rekening = aset.kodeRekening || aset.golongan
  return {
    lokasi: sekali(
      `L|${wilayah.tingkat}|${wilayah.kodeProvinsi}|${wilayah.kodeKabKota}|${aset.komptabilitas}|${unit.kodePengguna}|${unit.kodeKuasa}|${unit.kodeSubKuasa}`,
      () => kodeLokasi({ ...wilayah, ...unit, komptabilitas: aset.komptabilitas }),
    ),
    barang: sekali(`B|${rekening}`, () => kodeBarangLengkap(rekening)),
    tahun: Number(aset.tanggalPerolehan.slice(0, 4)),
  }
}

/** Nomor berikutnya. `maju` bernilai true bila nomor benar-benar dipakai; false hanya untuk pratinjau. */
export function registerBaru(aset: DataRegister, skpd: Skpd, lokasi: Location | undefined, maju = true): string {
  const b = bagian(aset, skpd, lokasi)
  const kunci = kunciUrut(b.lokasi, b.barang)
  const urut = (terakhir.get(kunci) ?? 0) + 1
  if (maju) terakhir.set(kunci, urut)
  return susunRegister(b.lokasi, b.barang, b.tahun, urut)
}

/** Kode unit berubah tetapi barangnya sama: nomor urut dibawa ke kode baru. */
export function registerDipindah(aset: Asset, skpd: Skpd, lokasi: Location | undefined): string {
  const lama = uraiRegister(aset.kodeRegister)
  if (!lama) return registerBaru(aset, skpd, lokasi)
  const b = bagian(aset, skpd, lokasi)
  const kunci = kunciUrut(b.lokasi, lama.barang)
  terakhir.set(kunci, Math.max(terakhir.get(kunci) ?? 0, lama.urut))
  return susunRegister(b.lokasi, lama.barang, b.tahun, lama.urut)
}

/** Menyusun ulang setelah SKPD, lokasi, kode barang, tahun, atau komptabilitas berubah. */
export function registerDiperbarui(aset: Asset, skpd: Skpd, lokasi: Location | undefined): string {
  const lama = uraiRegister(aset.kodeRegister)
  const b = bagian(aset, skpd, lokasi)
  // Selama unit dan kode barang tetap, nomor urutnya dipertahankan.
  if (lama && kunciUrut(lama.lokasi, lama.barang) === kunciUrut(b.lokasi, b.barang)) {
    return susunRegister(b.lokasi, b.barang, b.tahun, lama.urut)
  }
  return registerBaru(aset, skpd, lokasi)
}

/** Segmen pengguna, kuasa, dan sub kuasa dari kode unit bertitik, sesuai susunannya pada kode lokasi. */
export const segmenUnit = (kodeUnit: string): string => {
  const [urusan, bidang, pengguna, kuasa, subKuasa] = kodeUnit.split('.')
  return [`${urusan}${bidang}${pengguna}`, kuasa ?? '00000', subKuasa ?? '00000'].join('.')
}

/**
 * Koreksi kode unit pada master: nomor urut ikut pindah, lalu dikembalikan fungsi
 * yang menulis ulang segmen unit pada kode register atau NIBAR.
 */
export function gantiKodeUnit(peta: Map<string, string>): (kode: string) => string {
  const panjang = 'PPPPPP.KKKKK.SSSSS'.length
  const pindahan: [string, number][] = []
  for (const [kunci, urut] of terakhir) {
    const unit = peta.get(kunci.slice(0, panjang))
    if (!unit) continue
    terakhir.delete(kunci)
    pindahan.push([unit + kunci.slice(panjang), urut])
  }
  for (const [kunci, urut] of pindahan) terakhir.set(kunci, Math.max(terakhir.get(kunci) ?? 0, urut))
  return (kode) => {
    const unit = peta.get(kode.slice(AWAL_UNIT, AWAL_UNIT + panjang))
    return unit ? kode.slice(0, AWAL_UNIT) + unit + kode.slice(AWAL_UNIT + panjang) : kode
  }
}

/** Nomor urut kode label per golongan; tidak pernah dipakai ulang. */
const urutLabel = new Map<string, number>()

export function labelBaru(kib: KibCode, waktu: string): string {
  const urut = (urutLabel.get(kib) ?? 0) + 1
  urutLabel.set(kib, urut)
  return susunKodeLabel(kib, new Date(waktu), urut)
}

export const kosongkanRegister = (): void => {
  terakhir.clear()
  urutLabel.clear()
}

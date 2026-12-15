/**
 * Mock master organisasi. SKPD tetap disimpan di `skpdList` (dirujuk aset lewat id dan nama);
 * level lain di `unitOrganisasi`. Perubahan nama atau kode diteruskan ke semua data yang merujuk.
 */
import { ApiError } from '$lib/api/errors'
import { canAddMasterData } from '$lib/master-data-permissions'
import {
  kodeInduk, LEVEL_UNIT, LEVEL_UNIT_LABEL, lebarSegmen, levelDariKode, rapikanKodeUnit, type LevelUnit,
} from '$lib/organisasi'
import type { Skpd, SkpdCreate, UnitOrganisasi, UnitOrganisasiInput, UserRole } from '$lib/types'
import {
  assets, disposals, locations, maintenances, mutations, procurements, rkbmds, skpdList, unitOrganisasi, users,
  utilizations,
} from './db'
import { daftarMutasi } from './mutasi'
import { sesiOpname } from './opname'
import { gantiKodeUnit, registerDipindah, segmenUnit } from './register'

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })
const rapi = (v: unknown) => String(v ?? '').trim()

let urutan = 0
const idBaru = (awalan: string) => `${awalan}-${Date.now().toString(36)}-${(urutan++).toString(36)}`

const sebagaiUnit = (s: Skpd): UnitOrganisasi => ({ ...s, level: 'PENGGUNA', parentId: s.parentId ?? null })

/** Urut kode sama dengan urutan pohon karena lebar tiap segmen tetap. */
export const semuaUnit = (): UnitOrganisasi[] =>
  [...unitOrganisasi, ...skpdList.map(sebagaiUnit)].sort((a, b) => a.kode.localeCompare(b.kode))

const cariSumber = (id: string): Skpd | UnitOrganisasi | undefined =>
  skpdList.find((s) => s.id === id) ?? unitOrganisasi.find((u) => u.id === id)

const levelSumber = (x: Skpd | UnitOrganisasi): LevelUnit => ('level' in x ? x.level : 'PENGGUNA')

const sumberDariKode = (kode: string) =>
  skpdList.find((s) => s.kode === kode) ?? unitOrganisasi.find((u) => u.kode === kode)

/** SKPD yang membawahi sebuah unit kuasa atau sub kuasa. */
export const skpdDariUnit = (kode: string): Skpd | undefined =>
  skpdList.find((s) => kode.startsWith(`${s.kode}.`))

/** Membuat urusan dan bidang yang belum ada, agar SKPD selalu punya induk. */
function pastikanInduk(kode: string): string | null {
  const induk = kodeInduk(kode)
  if (!induk) return null
  const ada = sumberDariKode(induk)
  if (ada) return ada.id
  const level = levelDariKode(induk)
  if (level !== 'URUSAN' && level !== 'BIDANG') {
    throw tolak(400, `Induk ${induk} belum ada`, `Daftarkan dulu ${LEVEL_UNIT_LABEL[level]} ${induk}.`)
  }
  const baru: UnitOrganisasi = {
    id: idBaru('org'), kode: induk, nama: `${LEVEL_UNIT_LABEL[level]} ${induk}`, level,
    parentId: pastikanInduk(induk), aktif: true,
  }
  unitOrganisasi.push(baru)
  return baru.id
}

export function tambahSkpd(s: SkpdCreate): void {
  const kode = rapikanKodeUnit(rapi(s.kode))
  skpdList.push({
    id: idBaru('skpd'),
    parentId: pastikanInduk(kode),
    kode,
    nama: rapi(s.nama),
    singkatan: rapi(s.singkatan),
    kepala: rapi(s.kepala),
    pengurusBarang: rapi(s.pengurusBarang),
    alamat: rapi(s.alamat),
    telepon: rapi(s.telepon),
    jumlahAset: 0,
    nilaiAset: 0,
    aktif: true,
  })
}

/** Tambah atau perbarui satu unit dari baris impor; kuncinya kode. */
export function imporUnit(baris: Record<string, string>): void {
  const kode = rapikanKodeUnit(baris.kode)
  const lama = sumberDariKode(kode)
  if (lama) {
    // Kolom yang kosong tidak menimpa data yang sudah ada.
    Object.assign(lama, {
      ...(baris.singkatan && { singkatan: baris.singkatan }),
      ...(baris.kepala && { kepala: baris.kepala }),
      ...(baris.pengurus_barang && { pengurusBarang: baris.pengurus_barang }),
      ...(baris.alamat && { alamat: baris.alamat }),
      ...(baris.telepon && { telepon: baris.telepon }),
    })
    return
  }
  const level = levelDariKode(kode)
  if (level === 'PENGGUNA') {
    tambahSkpd({ ...baris, pengurusBarang: baris.pengurus_barang } as unknown as SkpdCreate)
    return
  }
  unitOrganisasi.push({
    id: idBaru('org'), kode, nama: baris.nama, level, parentId: pastikanInduk(kode), aktif: true,
    kepala: baris.kepala || undefined,
  })
}

/** Nilai kode kuasa, sub kuasa, dan nama unit pada lokasi selalu mengikuti unit yang dipilih. */
export function isiUnitLokasi(lokasi: (typeof locations)[number]): void {
  const unit = unitOrganisasi.find((u) => u.id === lokasi.unitId)
  const segmen = unit?.kode.split('.') ?? []
  lokasi.kodeKuasa = segmen[3] ?? '00000'
  lokasi.kodeSubKuasa = segmen[4] ?? '00000'
  lokasi.unitNama = unit?.nama
}

/** Mengganti nilai pada kunci tertentu, menelusuri objek dan larik bersarang. */
function gantiNilai(akar: unknown, kunci: Set<string>, peta: Map<string, string>): void {
  if (!akar || typeof akar !== 'object') return
  for (const [nama, nilai] of Object.entries(akar)) {
    if (typeof nilai === 'string') {
      const baru = kunci.has(nama) ? peta.get(nilai) : undefined
      if (baru !== undefined) (akar as Record<string, unknown>)[nama] = baru
    } else gantiNilai(nilai, kunci, peta)
  }
}

/** Data kecil yang menyimpan salinan nama SKPD atau kode register. */
const dataTerkait = (tambahan: unknown[]) => [
  locations, users, rkbmds, procurements, utilizations, maintenances, disposals, daftarMutasi, sesiOpname, ...tambahan,
]

function gantiNamaSkpd(skpd: Skpd, lama: string, tambahan: unknown[]): void {
  const peta = new Map([[lama, skpd.nama]])
  const kunci = new Set(['skpdNama', 'asalSkpdNama'])
  for (const daftar of dataTerkait(tambahan)) gantiNilai(daftar, kunci, peta)
  for (const aset of assets) if (aset.skpdId === skpd.id) aset.skpdNama = skpd.nama
}

/**
 * Menyusun ulang kode register dan NIBAR setelah kode unit dikoreksi (Permendagri 47/2021 Pasal 46 ayat 5).
 * NIBAR aset yang sudah dimutasi ke unit lain ikut dikoreksi karena masih memuat kode lama.
 */
function susunUlangRegister(skpdIds: Set<string>, kodeAwal: Map<string, string>, tambahan: unknown[]): void {
  const petaUnit = new Map<string, string>()
  for (const unit of [...skpdList, ...unitOrganisasi]) {
    const lama = kodeAwal.get(unit.id)
    // Urusan dan bidang tidak punya segmen sendiri pada kode lokasi.
    if (lama && lama !== unit.kode && lama.split('.').length >= 3) petaUnit.set(segmenUnit(lama), segmenUnit(unit.kode))
  }
  const tulisUlang = gantiKodeUnit(petaUnit)
  const skpd = new Map(skpdList.map((s) => [s.id, s]))
  const lokasi = new Map(locations.map((l) => [l.id, l]))
  const peta = new Map<string, string>()
  for (const aset of assets) {
    if (aset.nibar) {
      const baru = tulisUlang(aset.nibar)
      if (baru !== aset.nibar) {
        peta.set(aset.nibar, baru)
        aset.nibar = baru
      }
    }
    if (!skpdIds.has(aset.skpdId)) continue
    const lama = aset.kodeRegister
    aset.kodeRegister = registerDipindah(aset, skpd.get(aset.skpdId)!, lokasi.get(aset.lokasiId))
    peta.set(lama, aset.kodeRegister)
  }
  const kunci = new Set(['kodeRegister', 'asetKodeRegister', 'nibar'])
  // Riwayat mutasi sengaja tidak diubah: ia mencatat keadaan saat peristiwa.
  for (const daftar of dataTerkait(tambahan)) if (daftar !== mutations) gantiNilai(daftar, kunci, peta)
}

/** Kode anak mengikuti induk; mengembalikan id SKPD yang kode pengguna, kuasa, atau sub kuasanya ikut berubah. */
function teruskanKode(akar: Skpd | UnitOrganisasi): Set<string> {
  const skpdBerubah = new Set<string>()
  const telusur = (induk: Skpd | UnitOrganisasi) => {
    if (levelSumber(induk) === 'PENGGUNA') skpdBerubah.add(induk.id)
    for (const anak of [...skpdList, ...unitOrganisasi]) {
      if (anak.parentId !== induk.id) continue
      anak.kode = `${induk.kode}.${anak.kode.split('.').at(-1)}`
      telusur(anak)
    }
  }
  telusur(akar)
  if (LEVEL_UNIT.indexOf(levelSumber(akar)) > 2) {
    const skpd = skpdDariUnit(akar.kode)
    if (skpd) skpdBerubah.add(skpd.id)
  }
  return skpdBerubah
}

function periksaIsian(input: UnitOrganisasiInput, lama: Skpd | UnitOrganisasi | undefined) {
  const induk = input.parentId ? cariSumber(input.parentId) : undefined
  if (input.parentId && !induk) throw tolak(400, 'Induk tidak ditemukan')
  const urutanInduk = induk ? LEVEL_UNIT.indexOf(levelSumber(induk)) : -1
  const level = LEVEL_UNIT[urutanInduk + 1]
  if (!level) throw tolak(400, 'Sub kuasa pengguna tidak bisa punya bawahan')
  if (lama && level !== levelSumber(lama)) {
    throw tolak(400, 'Tingkatan tidak boleh berubah', 'Pilih induk pada tingkatan yang sama dengan induk sekarang.')
  }

  const lebar = lebarSegmen(level)
  const segmen = rapi(input.segmen)
  if (!/^\d+$/.test(segmen) || segmen.length > lebar || Number(segmen) === 0) {
    throw tolak(400, 'Kode tidak valid', `Kode ${LEVEL_UNIT_LABEL[level]} berupa angka 1 sampai ${'9'.repeat(lebar)}.`)
  }
  const kode = [induk?.kode, segmen.padStart(lebar, '0')].filter(Boolean).join('.')
  const bentrok = sumberDariKode(kode)
  if (bentrok && bentrok.id !== lama?.id) throw tolak(409, `Kode ${kode} sudah dipakai ${bentrok.nama}`)

  const nama = rapi(input.nama)
  if (!nama) throw tolak(400, 'Nama wajib diisi')
  if (level === 'PENGGUNA') {
    if (!rapi(input.singkatan)) throw tolak(400, 'Singkatan SKPD wajib diisi')
    // Nama SKPD menjadi rujukan lokasi, pengguna, dan dokumen.
    if (skpdList.some((s) => s.id !== lama?.id && s.nama.toLowerCase() === nama.toLowerCase())) {
      throw tolak(409, `SKPD bernama ${nama} sudah ada`)
    }
  }
  return { level, kode, nama }
}

const isian = (input: UnitOrganisasiInput) => ({
  singkatan: rapi(input.singkatan),
  kepala: rapi(input.kepala),
  pengurusBarang: rapi(input.pengurusBarang),
  alamat: rapi(input.alamat),
  telepon: rapi(input.telepon),
  aktif: input.aktif !== false,
})

function ubahUnit(id: string, input: UnitOrganisasiInput, tambahan: unknown[]): UnitOrganisasi {
  const lama = cariSumber(id)
  if (!lama) throw tolak(404, 'Unit tidak ditemukan')
  const { level, kode, nama } = periksaIsian(input, lama)
  const sebelum = { nama: lama.nama, kode: lama.kode }
  const kodeAwal = new Map([...skpdList, ...unitOrganisasi].map((u) => [u.id, u.kode]))
  Object.assign(lama, isian(input), { nama, kode, parentId: input.parentId })

  if (level === 'PENGGUNA' && nama !== sebelum.nama) gantiNamaSkpd(lama as Skpd, sebelum.nama, tambahan)
  const skpdBerubah = kode !== sebelum.kode ? teruskanKode(lama) : new Set<string>()
  // Nama atau kode unit kuasa menempel pada lokasi.
  if (nama !== sebelum.nama || kode !== sebelum.kode) locations.forEach(isiUnitLokasi)
  if (skpdBerubah.size) susunUlangRegister(skpdBerubah, kodeAwal, tambahan)
  return { ...lama, level, parentId: input.parentId }
}

function tambahUnit(input: UnitOrganisasiInput): UnitOrganisasi {
  const { level, kode, nama } = periksaIsian(input, undefined)
  const isi = { ...isian(input), nama, kode, parentId: input.parentId }
  if (level === 'PENGGUNA') {
    const skpd: Skpd = { ...isi, id: idBaru('skpd'), jumlahAset: 0, nilaiAset: 0 }
    skpdList.push(skpd)
    return sebagaiUnit(skpd)
  }
  const unit: UnitOrganisasi = { ...isi, id: idBaru('org'), level }
  unitOrganisasi.push(unit)
  return unit
}

function hapusUnit(id: string, tambahan: unknown[]): void {
  const unit = cariSumber(id)
  if (!unit) throw tolak(404, 'Unit tidak ditemukan')
  const tolakHapus = (alasan: string) => tolak(409, `${unit.nama} tidak bisa dihapus`, alasan)
  if ([...skpdList, ...unitOrganisasi].some((a) => a.parentId === id)) throw tolakHapus('Masih punya unit bawahan.')
  if (locations.some((l) => l.unitId === id)) throw tolakHapus('Masih dipakai lokasi.')
  if (levelSumber(unit) === 'PENGGUNA') {
    const disebut = (x: unknown): boolean =>
      typeof x === 'string' ? x === unit.nama : !!x && typeof x === 'object' && Object.values(x).some(disebut)
    if (assets.some((a) => a.skpdId === id) || dataTerkait(tambahan).some(disebut)) {
      throw tolakHapus('Masih punya aset, lokasi, pengguna, atau dokumen. Nonaktifkan saja.')
    }
  }
  for (const daftar of [skpdList, unitOrganisasi] as { id: string }[][]) {
    const i = daftar.findIndex((x) => x.id === id)
    if (i >= 0) daftar.splice(i, 1)
  }
}

/** `tambahan` berisi daftar milik modul lain yang juga menyimpan nama SKPD atau kode register. */
export function mockOrganisasi(
  method: string,
  id: string | undefined,
  payload: Record<string, unknown>,
  role: UserRole,
  tambahan: unknown[],
): unknown {
  if (!canAddMasterData(role)) throw tolak(403, 'Tidak berwenang', 'Master organisasi hanya bisa diubah Super Admin dan Admin BMD.')
  const input = payload as unknown as UnitOrganisasiInput
  if (method === 'POST' && !id) return tambahUnit(input)
  if (method === 'PUT' && id) return ubahUnit(id, input, tambahan)
  if (method === 'DELETE' && id) return hapusUnit(id, tambahan)
  throw tolak(404, 'Endpoint tidak ditemukan')
}

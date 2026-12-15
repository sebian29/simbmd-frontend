/**
 * Aturan KIR (Kartu Inventaris Ruangan) dan opname fisik BMD.
 * Fungsi murni agar bisa diuji dan dipakai bersama oleh UI dan mock API.
 */
import type { Asset, Kondisi, OpnameItem, OpnameRingkas, RoomInventory, UserRole } from './types'

export const TANPA_RUANGAN = 'Tanpa ruangan'

/** Opname dianggap masih berlaku selama setahun, sesuai kewajiban inventarisasi minimal sekali setahun. */
export const MASA_BERLAKU_OPNAME_HARI = 365

const HARI_MS = 86_400_000

const PERAN_TULIS: UserRole[] = ['SUPER_ADMIN', 'ADMIN_BMD', 'PENGURUS_BARANG', 'PENYIMPAN_BARANG']
const PERAN_TERIKAT_SKPD: UserRole[] = ['PENGURUS_BARANG', 'PENYIMPAN_BARANG', 'KEPALA_SKPD']

export const bolehKelolaOpname = (role: UserRole | undefined): boolean => !!role && PERAN_TULIS.includes(role)
export const terikatSkpd = (role: UserRole | undefined): boolean => !!role && PERAN_TERIKAT_SKPD.includes(role)

export const namaRuangan = (ruangan: string | undefined): string => ruangan?.trim() || TANPA_RUANGAN

/** Aset yang sudah keluar dari pencatatan tidak ikut KIR maupun opname. */
export const masihDicatat = (aset: Pick<Asset, 'status'>): boolean =>
  aset.status !== 'DIHAPUSKAN' && aset.status !== 'DIMUSNAHKAN'

export const kunciRuangan = (aset: Pick<Asset, 'skpdId' | 'lokasiId' | 'ruangan'>): string =>
  [aset.skpdId, aset.lokasiId, namaRuangan(aset.ruangan)].join('|')

/** Status KIR: SELISIH bila ada barang yang belum ditemukan, LENGKAP bila semua barang diopname dalam setahun. */
export function statusRuangan(
  daftar: Pick<Asset, 'opnameTerakhir' | 'opnameTidakDitemukan'>[],
  sekarang: Date,
): RoomInventory['status'] {
  if (daftar.some((a) => a.opnameTidakDitemukan)) return 'SELISIH'
  const batas = sekarang.getTime() - MASA_BERLAKU_OPNAME_HARI * HARI_MS
  const semuaBaru = daftar.every((a) => a.opnameTerakhir && new Date(a.opnameTerakhir).getTime() >= batas)
  return semuaBaru ? 'LENGKAP' : 'BELUM_LENGKAP'
}

/** Kelompokkan aset per SKPD, lokasi, dan ruangan menjadi satu KIR. */
export function susunKir(daftar: Asset[], sekarang: Date): RoomInventory[] {
  const kelompok = new Map<string, Asset[]>()
  for (const aset of daftar) {
    if (!masihDicatat(aset)) continue
    const kunci = kunciRuangan(aset)
    const isi = kelompok.get(kunci)
    if (isi) isi.push(aset)
    else kelompok.set(kunci, [aset])
  }
  return [...kelompok].map(([id, isi]) => {
    const pertama = isi[0]
    const terakhir = isi
      .map((a) => a.opnameTerakhir)
      .filter((t): t is string => !!t)
      .sort()
      .at(-1)
    return {
      id,
      skpdId: pertama.skpdId,
      skpdNama: pertama.skpdNama,
      lokasiNama: pertama.lokasiNama,
      ruangan: namaRuangan(pertama.ruangan),
      penanggungJawab: pertama.penanggungJawab ?? pertama.pengurusBarang ?? '-',
      jumlahItem: isi.length,
      nilai: isi.reduce((jumlah, a) => jumlah + a.nilaiBuku, 0),
      terakhirOpname: terakhir,
      status: statusRuangan(isi, sekarang),
    }
  })
}

/** Aset yang wajib diperiksa pada sebuah sesi: seluruh SKPD, atau satu ruangan saja. */
export function asetUntukOpname(daftar: Asset[], skpdId: string, ruangan?: string, lokasiId?: string): Asset[] {
  const sasaran = ruangan?.trim() ? namaRuangan(ruangan) : null
  return daftar.filter(
    (a) =>
      a.skpdId === skpdId &&
      masihDicatat(a) &&
      (sasaran === null || (namaRuangan(a.ruangan) === sasaran && (!lokasiId || a.lokasiId === lokasiId))),
  )
}

export function butirOpname(aset: Asset): OpnameItem {
  return {
    assetId: aset.id,
    kodeRegister: aset.kodeRegister,
    nama: aset.nama,
    lokasiNama: aset.lokasiNama,
    ruanganTercatat: namaRuangan(aset.ruangan),
    kondisiTercatat: aset.kondisi,
    nilaiBuku: aset.nilaiBuku,
    hasil: null,
  }
}

export interface Selisih {
  hilang: boolean
  kondisiBeda: boolean
  ruanganBeda: boolean
}

/** Kondisi dan ruangan fisik hanya dibandingkan bila barangnya ditemukan. */
export function selisihButir(butir: OpnameItem): Selisih {
  if (butir.hasil === 'TIDAK_DITEMUKAN') return { hilang: true, kondisiBeda: false, ruanganBeda: false }
  if (butir.hasil !== 'DITEMUKAN') return { hilang: false, kondisiBeda: false, ruanganBeda: false }
  return {
    hilang: false,
    kondisiBeda: !!butir.kondisiFisik && butir.kondisiFisik !== butir.kondisiTercatat,
    ruanganBeda: !!butir.ruanganFisik && namaRuangan(butir.ruanganFisik) !== butir.ruanganTercatat,
  }
}

export function ringkasOpname(butir: OpnameItem[], jumlahTemuan: number): OpnameRingkas {
  const hasil: OpnameRingkas = {
    totalAset: butir.length,
    sudahDicek: 0,
    ditemukan: 0,
    tidakDitemukan: 0,
    kondisiBerbeda: 0,
    ruanganBerbeda: 0,
    jumlahTemuan,
    selisihNilai: 0,
  }
  for (const b of butir) {
    if (b.hasil === null) continue
    hasil.sudahDicek++
    const s = selisihButir(b)
    if (s.hilang) {
      hasil.tidakDitemukan++
      hasil.selisihNilai -= b.nilaiBuku
    } else {
      hasil.ditemukan++
    }
    if (s.kondisiBeda) hasil.kondisiBerbeda++
    if (s.ruanganBeda) hasil.ruanganBerbeda++
  }
  return hasil
}

export const persenOpname = (r: Pick<OpnameRingkas, 'sudahDicek' | 'totalAset'>): number =>
  r.totalAset === 0 ? 0 : Math.round((r.sudahDicek / r.totalAset) * 100)

/** Sesi hanya boleh diselesaikan setelah setiap barang diperiksa. */
export const belumDiperiksa = (butir: OpnameItem[]): number => butir.filter((b) => b.hasil === null).length

/** Dua sesi bentrok bila SKPD sama dan salah satunya mencakup seluruh SKPD atau ruangan keduanya sama. */
export function cakupanBentrok(
  a: { skpdId: string; ruangan?: string; lokasiId?: string },
  b: { skpdId: string; ruangan?: string; lokasiId?: string },
): boolean {
  if (a.skpdId !== b.skpdId) return false
  if (!a.ruangan?.trim() || !b.ruangan?.trim()) return true
  if (a.lokasiId && b.lokasiId && a.lokasiId !== b.lokasiId) return false
  return namaRuangan(a.ruangan) === namaRuangan(b.ruangan)
}

export const kondisiTerbaru = (butir: OpnameItem): Kondisi => butir.kondisiFisik ?? butir.kondisiTercatat

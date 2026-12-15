/**
 * Penyusutan garis lurus per bulan. Fungsi murni, dipakai bersama oleh UI, laporan, dan mock API.
 *
 * Aturan:
 * - Bulan perolehan dihitung penuh. Posisi pada suatu tanggal memuat penyusutan sampai akhir bulan
 *   sebelumnya.
 * - Pemeliharaan atau perubahan umur ekonomis berlaku mulai bulan kejadiannya: nilai buku saat itu
 *   ditambah biaya, lalu dibagi sisa bulan yang baru. Penyusutan bulan-bulan sebelumnya tetap.
 * - Sisa masa manfaat habis tetapi masih ada nilai buku: dihabiskan dalam 12 bulan.
 */
import { bulatSen } from './utils/format.ts'

export interface PenyesuaianAset {
  /** Tanggal pekerjaan atau tanggal aturan berubah. */
  tanggal: string
  /** Biaya yang dikapitalisasi; nol untuk perubahan umur saja. */
  nilai: number
  /** Perubahan umur ekonomis dalam tahun; boleh negatif. */
  tambahTahun: number
  /** Nomor pekerjaan atau sumber perubahan, untuk ditampilkan di jadwal. */
  keterangan?: string
}

export interface DasarPenyusutan {
  tanggalPerolehan: string
  /** Termasuk semua biaya pada `penyesuaian`. */
  nilaiPerolehan: number
  /** Umur ekonomis sekarang, termasuk semua perubahan pada `penyesuaian`. */
  umurEkonomis: number
  penyesuaian?: PenyesuaianAset[]
}

export interface PosisiPenyusutan {
  akumulasiPenyusutan: number
  nilaiBuku: number
  sisaBulan: number
  /** Beban untuk bulan berjalan. */
  bebanBulanan: number
}

export interface KejadianPenyusutan {
  tanggal: string
  keterangan?: string
  nilai: number
  tambahTahun: number
  bukuSebelum: number
  bukuSesudah: number
  bebanSebelum: number
  bebanSesudah: number
  sisaSebelum: number
  sisaSesudah: number
}

export interface BarisPenyusutan {
  tahun: number
  nilaiBukuAwal: number
  /** Biaya yang dikapitalisasi pada tahun itu. */
  penambahan: number
  kejadian: KejadianPenyusutan[]
  /** Jumlah bulan yang disusutkan pada tahun itu. */
  bulan: number
  beban: number
  akumulasi: number
  nilaiBuku: number
}

const indeksBulan = (tanggal: string | Date): number => {
  const d = new Date(tanggal)
  return d.getFullYear() * 12 + d.getMonth()
}

/** Jalankan penyusutan bulan demi bulan. `kejadianSampai` membatasi bulan penyesuaian yang belum tiba. */
function mesin(aset: DasarPenyusutan, kejadianSampai: number) {
  const mulai = indeksBulan(aset.tanggalPerolehan)
  const daftar = (aset.penyesuaian ?? [])
    .map((p) => ({ ...p, bulan: Math.max(mulai, Math.min(indeksBulan(p.tanggal), kejadianSampai)) }))
    .sort((a, b) => a.bulan - b.bulan)

  let bulan = mulai
  let buku = aset.nilaiPerolehan - daftar.reduce((t, p) => t + p.nilai, 0)
  let sisa = (aset.umurEkonomis - daftar.reduce((t, p) => t + p.tambahTahun, 0)) * 12
  let akumulasi = 0
  let berikut = 0

  const beban = () => (sisa > 0 ? buku / sisa : 0)

  const terapkan = (): KejadianPenyusutan[] => {
    const terjadi: KejadianPenyusutan[] = []
    while (berikut < daftar.length && daftar[berikut].bulan <= bulan) {
      const p = daftar[berikut++]
      const bukuSebelum = buku
      const bebanSebelum = beban()
      const sisaSebelum = sisa
      buku += p.nilai
      sisa = Math.max(0, sisa + p.tambahTahun * 12)
      if (sisa === 0 && buku > 0.5) sisa = 12
      terjadi.push({
        tanggal: p.tanggal,
        keterangan: p.keterangan,
        nilai: p.nilai,
        tambahTahun: p.tambahTahun,
        bukuSebelum: bulatSen(bukuSebelum),
        bukuSesudah: bulatSen(buku),
        bebanSebelum: bulatSen(bebanSebelum),
        bebanSesudah: bulatSen(beban()),
        sisaSebelum,
        sisaSesudah: sisa,
      })
    }
    return terjadi
  }

  return {
    get bulan() {
      return bulan
    },
    get selesai() {
      return berikut >= daftar.length && (sisa <= 0 || buku <= 0.5)
    },
    terapkan,
    beban,
    posisi: () => ({ buku, sisa, akumulasi }),
    /** Susutkan satu bulan dan kembalikan bebannya. */
    maju(): number {
      const beban = sisa > 0 ? buku / sisa : 0
      akumulasi += beban
      buku -= beban
      if (sisa > 0) sisa -= 1
      bulan += 1
      return beban
    },
  }
}

export function posisiPenyusutan(aset: DasarPenyusutan, perTanggal: string | Date): PosisiPenyusutan {
  if (aset.umurEkonomis <= 0) {
    return { akumulasiPenyusutan: 0, nilaiBuku: aset.nilaiPerolehan, sisaBulan: 0, bebanBulanan: 0 }
  }
  const akhir = indeksBulan(perTanggal)
  // Tanpa penyesuaian, garis lurus bisa dihitung langsung; penting untuk data berjumlah besar.
  if (!aset.penyesuaian?.length) {
    const total = aset.umurEkonomis * 12
    const dilalui = Math.min(total, Math.max(0, akhir - indeksBulan(aset.tanggalPerolehan)))
    const akumulasiLurus = bulatSen((aset.nilaiPerolehan * dilalui) / total)
    return {
      akumulasiPenyusutan: akumulasiLurus,
      nilaiBuku: aset.nilaiPerolehan - akumulasiLurus,
      sisaBulan: total - dilalui,
      bebanBulanan: dilalui < total ? bulatSen(aset.nilaiPerolehan / total) : 0,
    }
  }
  const m = mesin(aset, akhir)
  while (m.bulan < akhir) {
    m.terapkan()
    m.maju()
  }
  m.terapkan()
  const { akumulasi, sisa } = m.posisi()
  const akumulasiBulat = Math.min(aset.nilaiPerolehan, bulatSen(akumulasi))
  return {
    akumulasiPenyusutan: akumulasiBulat,
    nilaiBuku: aset.nilaiPerolehan - akumulasiBulat,
    sisaBulan: sisa,
    bebanBulanan: bulatSen(m.beban()),
  }
}

/** Jadwal per tahun dari tahun perolehan sampai habis disusutkan. */
export function jadwalPenyusutan(aset: DasarPenyusutan): BarisPenyusutan[] {
  if (aset.umurEkonomis <= 0) return []
  const m = mesin(aset, Number.MAX_SAFE_INTEGER)
  const baris: BarisPenyusutan[] = []
  while (!m.selesai) {
    const tahun = Math.floor(m.bulan / 12)
    let terakhir = baris[baris.length - 1]
    if (terakhir?.tahun !== tahun) {
      terakhir = { tahun, bulan: 0, nilaiBukuAwal: m.posisi().buku, penambahan: 0, kejadian: [], beban: 0, akumulasi: 0, nilaiBuku: 0 }
      baris.push(terakhir)
    }
    for (const k of m.terapkan()) {
      terakhir.kejadian.push(k)
      terakhir.penambahan += k.nilai
    }
    if (m.maju() > 0) terakhir.bulan += 1
    const { akumulasi, buku } = m.posisi()
    terakhir.akumulasi = akumulasi
    terakhir.nilaiBuku = Math.max(0, buku)
  }
  // Beban diturunkan dari angka bulat agar tiap baris pas: awal + penambahan - beban = akhir.
  return baris.map((b) => {
    const nilaiBukuAwal = bulatSen(b.nilaiBukuAwal)
    const nilaiBuku = bulatSen(b.nilaiBuku)
    return { ...b, nilaiBukuAwal, nilaiBuku, beban: nilaiBukuAwal + b.penambahan - nilaiBuku, akumulasi: bulatSen(b.akumulasi) }
  })
}

/** Total beban penyusutan pada satu tahun buku. */
export const bebanSetahun = (aset: DasarPenyusutan, tahun: number): number =>
  jadwalPenyusutan(aset).find((b) => b.tahun === tahun)?.beban ?? 0

/** Satu baris simulasi: aset induk, atau satu pemeliharaan atau perubahan umur. Masa dalam bulan. */
export interface BarisKapitalisasi {
  /** Kosong pada baris aset induk. */
  kejadian?: KejadianPenyusutan
  tahun: number
  nilai: number
  nilaiBukuSetelah: number
  umurAwal: number
  persen: number
  dilalui: number
  sisa: number
  tambahan: number
  total: number
  bebanSetahun: number
  akumulasi: number
  nilaiBuku: number
}

/**
 * Riwayat kapitalisasi satu aset per 31 Desember tahun pelaporan, baris induk lebih dulu.
 * Kejadian sesudah tahun itu tidak ikut.
 */
export function rincianKapitalisasi(aset: DasarPenyusutan, tahunPelaporan: number): BarisKapitalisasi[] {
  const batas = new Date(tahunPelaporan + 1, 0, 1)
  const akhir = indeksBulan(batas)
  if (indeksBulan(aset.tanggalPerolehan) >= akhir) return []

  const semua = aset.penyesuaian ?? []
  const nanti = semua.filter((p) => new Date(p.tanggal) >= batas)
  const berlaku: DasarPenyusutan = {
    ...aset,
    penyesuaian: semua.filter((p) => new Date(p.tanggal) < batas),
    nilaiPerolehan: aset.nilaiPerolehan - nanti.reduce((t, p) => t + p.nilai, 0),
    umurEkonomis: aset.umurEkonomis - nanti.reduce((t, p) => t + p.tambahTahun, 0),
  }
  const indukNilai = berlaku.nilaiPerolehan - (berlaku.penyesuaian ?? []).reduce((t, p) => t + p.nilai, 0)
  const disusutkan = aset.umurEkonomis > 0
  const m = mesin(berlaku, akhir)
  const umurInduk = disusutkan ? m.posisi().sisa : 0

  const setahun = (buku: number, sisa: number) => (sisa > 0 ? bulatSen((buku * Math.min(12, sisa)) / sisa) : 0)
  let jumlahNilai = indukNilai
  let kini: BarisKapitalisasi = {
    tahun: new Date(aset.tanggalPerolehan).getFullYear(),
    nilai: indukNilai,
    nilaiBukuSetelah: indukNilai,
    umurAwal: umurInduk,
    persen: 0,
    dilalui: 0,
    sisa: umurInduk,
    tambahan: 0,
    total: umurInduk,
    bebanSetahun: setahun(indukNilai, umurInduk),
    akumulasi: 0,
    nilaiBuku: indukNilai,
  }
  const hasil = [kini]

  const tutup = (buku: number) => {
    kini.nilaiBuku = disusutkan ? Math.max(0, buku) : jumlahNilai
    kini.akumulasi = jumlahNilai - kini.nilaiBuku
    // Induk menampilkan sisa sesudah masa dilalui; baris pemeliharaan menampilkannya pada total.
    const sisa = Math.max(0, kini.total - kini.dilalui)
    if (kini.kejadian) kini.total = sisa
    else kini.sisa = kini.total = sisa
  }

  while (true) {
    for (const k of m.terapkan()) {
      // Mesin sudah menambahkan biayanya, jadi periode sebelumnya ditutup dengan nilai buku sebelum kejadian.
      tutup(k.bukuSebelum)
      const buku = kini.nilaiBuku + k.nilai
      const sisa = disusutkan ? k.sisaSesudah : 0
      jumlahNilai += k.nilai
      kini = {
        kejadian: k,
        tahun: new Date(k.tanggal).getFullYear(),
        nilai: k.nilai,
        nilaiBukuSetelah: buku,
        umurAwal: disusutkan ? k.sisaSebelum : 0,
        persen: indukNilai > 0 ? Math.floor((k.nilai / indukNilai) * 100) : 0,
        dilalui: 0,
        sisa: disusutkan ? k.sisaSebelum : 0,
        tambahan: k.tambahTahun * 12,
        total: sisa,
        bebanSetahun: setahun(buku, sisa),
        akumulasi: 0,
        nilaiBuku: buku,
      }
      hasil.push(kini)
    }
    if (m.bulan >= akhir) break
    if (m.maju() > 0) kini.dilalui += 1
  }
  tutup(bulatSen(m.posisi().buku))
  return hasil
}

/** Angka satu aset per 31 Desember tahun pelaporan, sama dengan jumlah baris `rincianKapitalisasi`. */
export function ringkasTahun(aset: DasarPenyusutan, tahun: number): { nilai: number; akumulasi: number; nilaiBuku: number; beban: number } {
  if (aset.penyesuaian?.length) {
    const rincian = rincianKapitalisasi(aset, tahun)
    const akhir = rincian.at(-1)
    return {
      nilai: rincian.reduce((t, r) => t + r.nilai, 0),
      akumulasi: akhir?.akumulasi ?? 0,
      nilaiBuku: akhir?.nilaiBuku ?? 0,
      beban: bebanSetahun(aset, tahun),
    }
  }
  const nilai = aset.nilaiPerolehan
  const total = aset.umurEkonomis * 12
  if (total <= 0) return { nilai, akumulasi: 0, nilaiBuku: nilai, beban: 0 }
  const mulai = indeksBulan(aset.tanggalPerolehan)
  const bukuAwalTahun = (t: number) =>
    bulatSen((nilai * (total - Math.min(total, Math.max(0, t * 12 - mulai)))) / total)
  const nilaiBuku = bukuAwalTahun(tahun + 1)
  return { nilai, akumulasi: nilai - nilaiBuku, nilaiBuku, beban: bukuAwalTahun(tahun) - nilaiBuku }
}

/** Perbarui akumulasi, nilai buku, dan sisa masa manfaat (tahun) ke posisi pada tanggal itu. */
export function segarkanPenyusutan(
  aset: DasarPenyusutan & {
    akumulasiPenyusutan: number
    nilaiBuku: number
    masaManfaatSisa: number
    status?: string
    posReklasifikasi?: string
  },
  perTanggal: string | Date = new Date(),
): void {
  // Aset bersejarah tanpa nilai; aset yang sudah dihapus berhenti disusutkan.
  if (aset.posReklasifikasi === 'BERSEJARAH' || aset.status === 'DIHAPUSKAN' || aset.status === 'DIMUSNAHKAN') return
  const p = posisiPenyusutan(aset, perTanggal)
  aset.akumulasiPenyusutan = p.akumulasiPenyusutan
  aset.nilaiBuku = p.nilaiBuku
  aset.masaManfaatSisa = Math.round((p.sisaBulan / 12) * 10) / 10
}

/** Bentuk ringkas untuk kolom laporan yang sempit: "14 th 5 bl". */
export function masaRingkas(bulan: number): string {
  if (!bulan) return '0'
  const n = Math.abs(bulan)
  const teks = [Math.floor(n / 12) && `${Math.floor(n / 12)} th`, n % 12 && `${n % 12} bl`].filter(Boolean).join(' ')
  return bulan < 0 ? `-${teks}` : teks
}

export function teksMasa(bulan: number): string {
  const tahun = Math.floor(bulan / 12)
  const sisa = Math.round(bulan % 12)
  return [tahun && `${tahun} tahun`, sisa && `${sisa} bulan`].filter(Boolean).join(' ') || '0 bulan'
}

/** Impor data aset: menerjemahkan satu baris berkas menjadi isian aset. Aturannya dipakai server dan diuji di sini. */
import { kibDariKode } from './reklasifikasi.ts'
import { CARA_PEROLEHAN_LABEL, KONDISI_LABEL } from './types.ts'
import type { Asset, CaraPerolehan, KodefikasiBarang, Kondisi, Location, Skpd, UserRole } from './types.ts'
import type { BarisImpor } from './impor.ts'

/** Baris per permintaan; kecil agar server tetap melayani pekerjaan lain di antaranya. */
export const BATCH_ASET = 200
export const MAKS_BATCH_ASET = 500

export const bolehImporAset = (role: UserRole | undefined): boolean =>
  role === 'SUPER_ADMIN' || role === 'ADMIN_BMD' || role === 'PENGURUS_BARANG' || role === 'PENYIMPAN_BARANG'

export interface RujukanAset {
  skpd: Skpd[]
  lokasi: Location[]
  kodefikasi: KodefikasiBarang[]
  /** Diisi untuk peran yang hanya boleh mencatat barang SKPD sendiri. */
  skpdWajib?: string
  hariIni: string
}

const rapi = (s: string | undefined) => (s ?? '').trim().toLowerCase()

/** Menerima 1500000, 1500000.5, 1.500.000, dan 1.500.000,50. */
export function angkaNominal(teks: string): number {
  const s = teks.replace(/^rp\.?/i, '').replace(/\s/g, '')
  if (!/^\d[\d.,]*$/.test(s)) return NaN
  if (s.includes(',')) return Number(s.replace(/\./g, '').replace(',', '.'))
  if (/^\d{1,3}(\.\d{3})+$/.test(s)) return Number(s.replace(/\./g, ''))
  return Number(s)
}

/** YYYY-MM-DD, DD/MM/YYYY, atau nomor seri tanggal Excel; kosong bila tidak sah. */
export function tanggalBaris(teks: string): string {
  const s = teks.trim()
  if (/^\d{5}(\.\d+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(s)) * 86_400_000).toISOString().slice(0, 10)
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s)
  const lokal = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s)
  const [t, b, h] = iso ? [iso[1], iso[2], iso[3]] : lokal ? [lokal[3], lokal[2], lokal[1]] : ['', '', '']
  if (!t) return ''
  const hasil = `${t}-${b.padStart(2, '0')}-${h.padStart(2, '0')}`
  const d = new Date(`${hasil}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === hasil ? hasil : ''
}

const cariPilihan = <T extends string>(teks: string, label: Record<T, string>): T | undefined =>
  (Object.keys(label) as T[]).find((k) => rapi(k) === rapi(teks).replace(/\s+/g, '_') || rapi(label[k]) === rapi(teks))

type CiriAset = Pick<
  Asset,
  'nama' | 'kodeRekening' | 'golongan' | 'skpdId' | 'lokasiId' | 'ruangan' | 'tanggalPerolehan' | 'nilaiPerolehan' | 'nomorDokumen' | 'merk' | 'tipe' | 'spesifikasi'
>

/** Dua aset dengan kunci sama dianggap duplikat. */
export const kunciAset = (a: Partial<CiriAset>): string =>
  JSON.stringify(
    [
      a.nama, a.kodeRekening ?? a.golongan, a.skpdId, a.lokasiId, a.ruangan, a.tanggalPerolehan?.slice(0, 10),
      Math.round((a.nilaiPerolehan ?? 0) * 100), a.nomorDokumen, a.merk, a.tipe, a.spesifikasi,
    ].map((v) => rapi(String(v ?? '')).replace(/\s+/g, ' ')),
  )

export type HasilBaris = { aset: Partial<Asset> & { umurBawaan?: number }; galat?: undefined } | { galat: string; aset?: undefined }

export function siapkanRujukan(r: RujukanAset) {
  const skpd = new Map<string, Skpd>()
  for (const s of r.skpd) for (const kunci of [s.kode, s.singkatan, s.nama]) if (kunci) skpd.set(rapi(kunci), s)
  const lokasi = new Map(r.lokasi.map((l) => [`${rapi(l.skpdNama)}|${rapi(l.nama)}`, l]))
  const kode = new Map(r.kodefikasi.map((k) => [k.kode, k]))
  return { skpd, lokasi, kode, skpdWajib: r.skpdWajib, hariIni: r.hariIni }
}

export function barisKeAset(b: BarisImpor, r: ReturnType<typeof siapkanRujukan>): HasilBaris {
  const kosong = ['nama', 'kode', 'skpd', 'lokasi', 'tanggal_perolehan', 'nilai_perolehan'].filter((k) => !b[k]?.trim())
  if (kosong.length) return { galat: `${kosong.join(', ')} wajib diisi.` }

  const kode = r.kode.get(b.kode.trim())
  if (!kode) return { galat: `Kode barang ${b.kode} tidak ada di master kodefikasi.` }
  if (!kode.aktif) return { galat: `Kode barang ${b.kode} tidak aktif.` }
  const kib = kibDariKode(kode.kode)
  if (!kib) return { galat: `Kode barang ${b.kode} bukan kode aset.` }

  const skpd = r.skpd.get(rapi(b.skpd))
  if (!skpd) return { galat: `SKPD "${b.skpd}" belum terdaftar.` }
  if (r.skpdWajib && skpd.nama !== r.skpdWajib) return { galat: `Anda hanya dapat mencatat barang ${r.skpdWajib}.` }
  const lokasi = r.lokasi.get(`${rapi(skpd.nama)}|${rapi(b.lokasi)}`)
  if (!lokasi) return { galat: `Lokasi "${b.lokasi}" tidak terdaftar pada ${skpd.nama}.` }

  const tanggal = tanggalBaris(b.tanggal_perolehan)
  if (!tanggal) return { galat: 'tanggal_perolehan harus berbentuk YYYY-MM-DD atau DD/MM/YYYY.' }
  if (tanggal > r.hariIni) return { galat: 'tanggal_perolehan tidak boleh melewati hari ini.' }
  const nilai = angkaNominal(b.nilai_perolehan)
  if (!(nilai > 0)) return { galat: 'nilai_perolehan harus angka lebih dari nol.' }

  const kondisi = b.kondisi ? cariPilihan<Kondisi>(b.kondisi, KONDISI_LABEL) : 'BAIK'
  if (!kondisi) return { galat: `Kondisi "${b.kondisi}" tidak dikenal.` }
  const cara = b.cara_perolehan ? cariPilihan<CaraPerolehan>(b.cara_perolehan, CARA_PEROLEHAN_LABEL) : 'APBD'
  if (!cara) return { galat: `Cara perolehan "${b.cara_perolehan}" tidak dikenal.` }
  const umur = b.umur_ekonomis ? Number(b.umur_ekonomis) : undefined
  if (umur !== undefined && !(Number.isInteger(umur) && umur >= 0)) return { galat: 'umur_ekonomis harus bilangan bulat.' }
  const luas = b.luas ? angkaNominal(b.luas) : undefined
  if (luas !== undefined && !(luas >= 0)) return { galat: 'luas harus angka.' }

  return {
    aset: {
      nama: b.nama.trim(),
      kib,
      kodefikasiId: kode.id,
      kodeRekening: kode.kode,
      namaRekening: kode.nama,
      golongan: kode.kode,
      jenis: kode.nama,
      skpdId: skpd.id,
      skpdNama: skpd.nama,
      lokasiId: lokasi.id,
      lokasiNama: lokasi.nama,
      alamat: lokasi.alamat,
      ruangan: b.ruangan?.trim() || undefined,
      tanggalPerolehan: tanggal,
      komponenNilai: { hargaBeli: nilai, pengiriman: 0, penyiapan: 0, pengujian: 0, profesional: 0, administrasi: 0, lainnya: 0 },
      kondisi,
      caraPerolehan: cara,
      sumberDana: b.sumber_dana?.trim() || CARA_PEROLEHAN_LABEL[cara],
      nomorDokumen: b.nomor_dokumen?.trim() ?? '',
      umurEkonomis: umur,
      // Tanah dan konstruksi dalam pengerjaan tidak disusutkan.
      umurBawaan: kib === 'A' || kib === 'F' ? 0 : undefined,
      merk: b.merk?.trim() || undefined,
      tipe: b.tipe?.trim() || undefined,
      luas,
      spesifikasi: b.spesifikasi?.trim() || undefined,
    },
  }
}

/** Mock impor referensi dan perubahan data kantor SKPD. */
import { ApiError } from '$lib/api/errors'
import { angkaRupiah, galatImpor, kunciBaris, type BarisImpor, type HasilImpor, type JenisImpor } from '$lib/impor'
import type { Location, SkpdCreate, UserRole } from '$lib/types'
import { canAddMasterData } from '$lib/master-data-permissions'
import { fundingSources, locations, skpdList } from './db'

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })

const periksaPeran = (role: UserRole) => {
  if (!canAddMasterData(role)) throw tolak(403, 'Tidak berwenang')
}

const rapi = (v: unknown) => String(v ?? '').trim()

export function tambahSkpd(s: SkpdCreate): void {
  skpdList.push({
    id: `skpd-${Date.now().toString(36)}-${skpdList.length}`,
    kode: rapi(s.kode),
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

export function mockUbahSkpd(id: string, payload: Record<string, unknown>, role: UserRole) {
  periksaPeran(role)
  const skpd = skpdList.find((s) => s.id === id)
  if (!skpd) throw tolak(404, 'SKPD tidak ditemukan')
  for (const k of ['kepala', 'pengurusBarang', 'alamat', 'telepon'] as const) {
    if (payload[k] !== undefined) skpd[k] = rapi(payload[k])
  }
  return { ...skpd }
}

export function mockImpor(sumber: string, payload: Record<string, unknown>, role: UserRole): HasilImpor {
  periksaPeran(role)
  const jenis: JenisImpor = sumber === 'locations' ? 'lokasi' : sumber === 'funding-sources' ? 'dana' : 'skpd'
  const baris = (Array.isArray(payload.baris) ? payload.baris : []) as BarisImpor[]
  const galat = galatImpor(jenis, baris, skpdList.map((s) => s.nama))

  // Nama SKPD dirujuk aset dan pengguna, sehingga tidak boleh berganti lewat impor.
  if (!galat.length && jenis === 'skpd') {
    baris.forEach((b, i) => {
      const lama = skpdList.find((s) => s.kode.toLowerCase() === b.kode.toLowerCase())
      if (lama && lama.nama !== b.nama) galat.push(`Baris ${i + 1}: kode ${b.kode} sudah dipakai ${lama.nama}.`)
    })
  }
  if (galat.length) throw tolak(400, 'Impor ditolak', galat.slice(0, 8).join(' '))

  const hasil: HasilImpor = { ditambahkan: 0, diperbarui: 0 }
  for (const b of baris) {
    const kunci = kunciBaris(jenis, b)
    let ada = false
    if (jenis === 'skpd') {
      const lama = skpdList.find((s) => s.kode.toLowerCase() === kunci)
      ada = !!lama
      // Kolom yang kosong tidak menimpa data yang sudah ada.
      if (lama) {
        lama.singkatan = b.singkatan
        lama.kepala = b.kepala || lama.kepala
        lama.pengurusBarang = b.pengurus_barang || lama.pengurusBarang
        lama.alamat = b.alamat || lama.alamat
        lama.telepon = b.telepon || lama.telepon
      } else {
        tambahSkpd({ ...b, pengurusBarang: b.pengurus_barang } as unknown as SkpdCreate)
      }
    } else if (jenis === 'lokasi') {
      const lama = locations.find((l) => kunciBaris(jenis, { skpd: l.skpdNama, nama: l.nama }) === kunci)
      ada = !!lama
      const isi = {
        nama: b.nama,
        skpdNama: skpdList.find((s) => s.nama.toLowerCase() === b.skpd.toLowerCase())!.nama,
        jenis: b.jenis.toUpperCase() as Location['jenis'],
      }
      const tambahan = { ...(b.alamat && { alamat: b.alamat }), ...(b.luas && { luas: angkaRupiah(b.luas) }) }
      if (lama) Object.assign(lama, isi, tambahan)
      else locations.push({ id: `loc-${Date.now().toString(36)}-${locations.length}`, alamat: '', ...isi, ...tambahan })
    } else {
      const lama = fundingSources.find((f) => kunciBaris(jenis, { kode: f.kode, tahun: String(f.tahun) }) === kunci)
      ada = !!lama
      const isi = { kode: b.kode, nama: b.nama, tahun: Number(b.tahun), pagu: angkaRupiah(b.pagu) }
      if (lama) Object.assign(lama, isi, b.realisasi ? { realisasi: angkaRupiah(b.realisasi) } : {})
      else fundingSources.push({ id: `fd-${Date.now().toString(36)}-${fundingSources.length}`, ...isi, realisasi: b.realisasi ? angkaRupiah(b.realisasi) : 0 })
    }
    hasil[ada ? 'diperbarui' : 'ditambahkan']++
  }
  return hasil
}

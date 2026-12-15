/** Mock impor referensi dan perubahan data kantor SKPD. */
import { ApiError } from '$lib/api/errors'
import { angkaRupiah, galatImpor, kunciBaris, type BarisImpor, type HasilImpor, type JenisReferensi } from '$lib/impor'
import type { CaraPerolehan, Location, UserRole } from '$lib/types'
import { rapikanKodeUnit } from '$lib/organisasi'
import { imporUnit, isiUnitLokasi, semuaUnit, skpdDariUnit } from './organisasi'
import { berpagu } from '$lib/sumber-dana'
import { canAddMasterData } from '$lib/master-data-permissions'
import { fundingSources, locations, skpdList, unitOrganisasi } from './db'

const tolak = (status: number, title: string, detail?: string) => new ApiError({ status, title, detail })

const periksaPeran = (role: UserRole) => {
  if (!canAddMasterData(role)) throw tolak(403, 'Tidak berwenang')
}

const rapi = (v: unknown) => String(v ?? '').trim()

export function mockImpor(sumber: string, payload: Record<string, unknown>, role: UserRole): HasilImpor {
  periksaPeran(role)
  const simulasi = payload.dryRun === true
  const jenis: JenisReferensi = sumber === 'locations' ? 'lokasi' : sumber === 'funding-sources' ? 'dana' : 'skpd'
  const baris = (Array.isArray(payload.baris) ? payload.baris : []) as BarisImpor[]
  // Satu batch tidak memuat seluruh berkas, jadi induk unit diperiksa saat ditulis.
  const galat = galatImpor(jenis, baris, jenis === 'lokasi' ? skpdList.map((s) => s.nama) : [])

  // Nama SKPD dirujuk aset dan pengguna, sehingga tidak boleh berganti lewat impor.
  if (!galat.length && jenis === 'skpd') {
    baris.forEach((b, i) => {
      const lama = semuaUnit().find((u) => u.kode === rapikanKodeUnit(b.kode))
      if (lama && lama.nama !== b.nama) galat.push(`Baris ${i + 2}: kode ${b.kode} sudah dipakai ${lama.nama}.`)
    })
  }
  if (!galat.length && jenis === 'lokasi') {
    baris.forEach((b, i) => {
      if (!b.kode_unit) return
      const kode = rapikanKodeUnit(b.kode_unit)
      const unit = unitOrganisasi.find((u) => u.kode === kode)
      if (!unit || skpdDariUnit(kode)?.nama.toLowerCase() !== b.skpd.toLowerCase()) {
        galat.push(`Baris ${i + 2}: kode unit ${b.kode_unit} bukan kuasa atau sub kuasa milik ${b.skpd}.`)
      }
    })
  }
  if (galat.length) throw tolak(400, 'Impor ditolak', galat.slice(0, 8).join(' '))

  const hasil: HasilImpor = { ditambahkan: 0, diperbarui: 0 }
  const berurut = jenis === 'skpd'
    ? [...baris].sort((a, b) => rapikanKodeUnit(a.kode).localeCompare(rapikanKodeUnit(b.kode)))
    : baris
  for (const b of berurut) {
    const kunci = kunciBaris(jenis, b)
    let ada = false
    if (jenis === 'skpd') {
      ada = semuaUnit().some((u) => u.kode === kunci)
      if (!simulasi) imporUnit({ ...b, kode: kunci })
    } else if (jenis === 'lokasi') {
      const lama = locations.find((l) => kunciBaris(jenis, { skpd: l.skpdNama, nama: l.nama }) === kunci)
      ada = !!lama
      const isi = {
        nama: b.nama,
        skpdNama: skpdList.find((s) => s.nama.toLowerCase() === b.skpd.toLowerCase())!.nama,
        jenis: b.jenis.toUpperCase() as Location['jenis'],
      }
      const tambahan = {
        ...(b.alamat && { alamat: b.alamat }),
        ...(b.luas && { luas: angkaRupiah(b.luas) }),
        ...(b.kode_unit && { unitId: unitOrganisasi.find((u) => u.kode === rapikanKodeUnit(b.kode_unit))!.id }),
      }
      if (simulasi) {
        // Hanya menghitung.
      } else {
        const lokasi = lama ?? { id: `loc-${Date.now().toString(36)}-${locations.length}`, alamat: '', ...isi }
        Object.assign(lokasi, isi, tambahan)
        isiUnitLokasi(lokasi)
        if (!lama) locations.push(lokasi)
      }
    } else {
      const lama = fundingSources.find((f) => kunciBaris(jenis, { kode: f.kode, tahun: String(f.tahun) }) === kunci)
      ada = !!lama
      const jenisDana = b.jenis.toUpperCase() as CaraPerolehan
      const isi = { kode: b.kode, nama: b.nama, tahun: Number(b.tahun), jenis: jenisDana, pagu: berpagu(jenisDana) ? angkaRupiah(b.pagu) : 0 }
      if (simulasi) {
        // Hanya menghitung.
      } else if (lama) Object.assign(lama, isi)
      else fundingSources.push({ id: `fd-${Date.now().toString(36)}-${fundingSources.length}`, ...isi, realisasi: 0 })
    }
    hasil[ada ? 'diperbarui' : 'ditambahkan']++
  }
  return hasil
}

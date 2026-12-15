import test from 'node:test'
import assert from 'node:assert/strict'
import { bebanSetahun, jadwalPenyusutan, posisiPenyusutan, rincianKapitalisasi, teksMasa } from '../src/lib/penyusutan.ts'

// Rp120 juta, umur 5 tahun, diperoleh Januari 2024: Rp2 juta per bulan.
const biasa = { tanggalPerolehan: '2024-01-15T12:00:00', nilaiPerolehan: 120_000_000, umurEkonomis: 5 }
// Pemeliharaan Rp30 juta pada Juli 2026 (setelah 30 bulan), umur +2 tahun.
const dipelihara = {
  ...biasa,
  nilaiPerolehan: 150_000_000,
  umurEkonomis: 7,
  penyesuaian: [{ tanggal: '2026-07-10T12:00:00', nilai: 30_000_000, tambahTahun: 2 }],
}

test('depreciation advances month by month from the acquisition month', () => {
  assert.equal(posisiPenyusutan(biasa, '2024-01-31T12:00:00').akumulasiPenyusutan, 0)
  assert.equal(posisiPenyusutan(biasa, '2024-02-01T12:00:00').akumulasiPenyusutan, 2_000_000)
  const p = posisiPenyusutan(biasa, '2026-07-01T12:00:00')
  assert.deepEqual(p, { akumulasiPenyusutan: 60_000_000, nilaiBuku: 60_000_000, sisaBulan: 30, bebanBulanan: 2_000_000 })
  assert.equal(posisiPenyusutan(biasa, '2040-01-01T12:00:00').nilaiBuku, 0)
})

test('maintenance keeps past months and spreads book value plus cost over the new remainder', () => {
  const p = posisiPenyusutan(dipelihara, '2026-07-20T12:00:00')
  assert.equal(p.akumulasiPenyusutan, 60_000_000)
  assert.equal(p.nilaiBuku, 90_000_000)
  assert.equal(p.sisaBulan, 54)
  assert.equal(p.bebanBulanan, 1_666_666.67)
  // Sebelum pekerjaan, angka yang sudah dibukukan sama dengan aset tanpa pemeliharaan.
  assert.equal(posisiPenyusutan(dipelihara, '2025-01-01T12:00:00').akumulasiPenyusutan, 24_000_000)
})

test('yearly schedule reflects the month the maintenance happened', () => {
  const baris = jadwalPenyusutan(dipelihara)
  assert.deepEqual(baris.map((b) => b.tahun), [2024, 2025, 2026, 2027, 2028, 2029, 2030])
  assert.equal(bebanSetahun(dipelihara, 2025), 24_000_000)
  assert.equal(bebanSetahun(dipelihara, 2026), Math.round(12_000_000 + 6 * (90_000_000 / 54)))
  assert.equal(baris.at(-1).akumulasi, 150_000_000)
  assert.equal(baris.at(-1).nilaiBuku, 0)
})

test('maintenance on a fully depreciated asset uses the added life, or 12 months without one', () => {
  const habis = (tambahTahun) => ({
    ...biasa,
    nilaiPerolehan: 132_000_000,
    umurEkonomis: 5 + tambahTahun,
    penyesuaian: [{ tanggal: '2030-01-05T12:00:00', nilai: 12_000_000, tambahTahun }],
  })
  assert.equal(posisiPenyusutan(habis(1), '2030-01-20T12:00:00').sisaBulan, 12)
  assert.equal(posisiPenyusutan(habis(0), '2030-02-01T12:00:00').akumulasiPenyusutan, 121_000_000)
})

test('a shorter useful life only changes months from that date on', () => {
  const diubah = { ...biasa, umurEkonomis: 4, penyesuaian: [{ tanggal: '2025-01-01T12:00:00', nilai: 0, tambahTahun: -1 }] }
  const p = posisiPenyusutan(diubah, '2025-01-20T12:00:00')
  assert.equal(p.akumulasiPenyusutan, 24_000_000)
  assert.equal(p.sisaBulan, 36)
})

test('assets without useful life are not depreciated', () => {
  const tanah = { ...biasa, umurEkonomis: 0 }
  assert.equal(posisiPenyusutan(tanah, '2030-01-01').nilaiBuku, 120_000_000)
  assert.deepEqual(jadwalPenyusutan(tanah), [])
})

test('month counts read as years and months', () => {
  assert.equal(teksMasa(54), '4 tahun 6 bulan')
  assert.equal(teksMasa(24), '2 tahun')
  assert.equal(teksMasa(0), '0 bulan')
})

test('the schedule shows what maintenance added, and each year still adds up', () => {
  const baris = jadwalPenyusutan(dipelihara)
  const tahun = baris.find((b) => b.tahun === 2026)
  assert.equal(tahun.penambahan, 30_000_000)
  assert.deepEqual(
    [tahun.kejadian[0].bukuSebelum, tahun.kejadian[0].bukuSesudah, tahun.kejadian[0].bebanSebelum],
    [60_000_000, 90_000_000, 2_000_000],
  )
  for (const b of baris) assert.equal(b.nilaiBukuAwal + b.penambahan - b.beban, b.nilaiBuku)
})

test('the report lists the asset first, then each maintenance, ending on the same position', () => {
  const [induk, rehab, ...lain] = rincianKapitalisasi(dipelihara, 2026)
  assert.equal(lain.length, 0)
  assert.deepEqual(
    [induk.kejadian, induk.nilai, induk.dilalui, induk.sisa, induk.akumulasi, induk.nilaiBuku],
    [undefined, 120_000_000, 30, 30, 60_000_000, 60_000_000],
  )
  assert.deepEqual(
    [rehab.nilaiBukuSetelah, rehab.persen, rehab.umurAwal, rehab.tambahan, rehab.dilalui, rehab.total],
    [90_000_000, 25, 30, 24, 6, 48],
  )
  assert.equal(rehab.bebanSetahun, 20_000_000)
  const posisi = posisiPenyusutan(dipelihara, '2027-01-01T12:00:00')
  assert.deepEqual([rehab.akumulasi, rehab.nilaiBuku], [posisi.akumulasiPenyusutan, posisi.nilaiBuku])
})

test('maintenance after the reporting year is left out of the report', () => {
  const baris = rincianKapitalisasi(dipelihara, 2025)
  assert.equal(baris.length, 1)
  assert.deepEqual([baris[0].nilai, baris[0].akumulasi, baris[0].sisa], [120_000_000, 48_000_000, 36])
  assert.deepEqual(rincianKapitalisasi(dipelihara, 2023), [])
})

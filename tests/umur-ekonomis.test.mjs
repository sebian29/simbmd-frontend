import test from 'node:test'
import assert from 'node:assert/strict'
import { hitungUlangUmur, sisaWaktuMs, umurDariKodefikasi } from '../src/lib/umur-ekonomis.ts'

const URUTAN = ['AKUN', 'KELOMPOK', 'JENIS', 'OBJEK', 'RINCIAN_OBJEK', 'SUB_RINCIAN_OBJEK', 'SUB_SUB_RINCIAN_OBJEK']
const kode = [
  { id: 'akun', parentId: null, level: 'AKUN' },
  { id: 'kelompok', parentId: 'akun', level: 'KELOMPOK' },
  { id: 'jenis', parentId: 'kelompok', level: 'JENIS' },
  { id: 'objek', parentId: 'jenis', level: 'OBJEK' },
  { id: 'rincian', parentId: 'objek', level: 'RINCIAN_OBJEK' },
  { id: 'sub', parentId: 'rincian', level: 'SUB_RINCIAN_OBJEK' },
]
const nilai = { kelompok: 5, rincian: 8, sub: 10 }

test('umur diambil dari level yang dipilih, kode lebih rinci diabaikan', () => {
  assert.equal(umurDariKodefikasi('sub', kode, 'RINCIAN_OBJEK', nilai, URUTAN), 8)
  assert.equal(umurDariKodefikasi('sub', kode, 'SUB_RINCIAN_OBJEK', nilai, URUTAN), 10)
})

test('kode tanpa nilai mengikuti induk terdekat', () => {
  assert.equal(umurDariKodefikasi('sub', kode, 'OBJEK', nilai, URUTAN), 5)
  assert.equal(umurDariKodefikasi('jenis', kode, 'RINCIAN_OBJEK', nilai, URUTAN), 5)
})

test('kode tanpa aturan sama sekali menghasilkan null', () => {
  assert.equal(umurDariKodefikasi('sub', kode, 'RINCIAN_OBJEK', {}, URUTAN), null)
  assert.equal(umurDariKodefikasi(undefined, kode, 'RINCIAN_OBJEK', nilai, URUTAN), null)
  assert.equal(umurDariKodefikasi('tidak-ada', kode, 'RINCIAN_OBJEK', nilai, URUTAN), null)
})

test('hitung ulang mempertahankan tambahan masa manfaat pemeliharaan', () => {
  const aset = { tanggalPerolehan: '2020-01-01T00:00:00Z', umurEkonomis: 7, masaManfaatPemeliharaan: 2 }
  const hasil = hitungUlangUmur(aset, 8)
  assert.equal(hasil.umurEkonomis, 10)
  assert.equal(hitungUlangUmur(aset, 5), null)
})

test('estimasi sisa waktu dari laju pemrosesan', () => {
  assert.equal(sisaWaktuMs(0, 25, 100, 5000), 15000)
  assert.equal(sisaWaktuMs(0, 0, 100, 5000), null)
  assert.equal(sisaWaktuMs(0, 100, 100, 5000), 0)
})

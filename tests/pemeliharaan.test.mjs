import test from 'node:test'
import assert from 'node:assert/strict'
import { galatMatriks, hitungTambahanUmur, matriksBawaan } from '../src/lib/pemeliharaan.ts'

const matriks = matriksBawaan()
const aset = { kib: 'B', nilaiPerolehan: 100, umurEkonomis: 10 }
const tahun = (biaya, ubah = {}) => hitungTambahanUmur({ ...aset, ...ubah }, biaya, matriks).tambahTahun

test('range upper bounds are inclusive', () => {
  assert.deepEqual([tahun(25), tahun(26), tahun(50), tahun(100)], [1, 2, 2, 4])
})

test('cost above the asset value uses the maximum percentage of useful life', () => {
  assert.equal(tahun(101), 5)
})

test('land, free work, and assets without useful life gain nothing', () => {
  assert.deepEqual([tahun(50, { kib: 'A' }), tahun(0), tahun(50, { umurEkonomis: 0 })], [0, 0, 0])
})

test('matrix must rise and end at 100', () => {
  assert.equal(galatMatriks(matriks.C), null)
  assert.match(galatMatriks({ rentang: [{ sampaiPersen: 90, tambahTahun: 1 }], maksPersenMasaManfaat: 50 }), /100/)
  assert.ok(galatMatriks({ rentang: [{ sampaiPersen: 100, tambahTahun: 1 }], maksPersenMasaManfaat: null }))
})

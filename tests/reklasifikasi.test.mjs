import test from 'node:test'
import assert from 'node:assert/strict'
import { kibDariKode, tujuanSah } from '../src/lib/reklasifikasi.ts'

const tetap = { kib: 'B', status: 'AKTIF' }

test('rusak berat, hilang, and unused fixed assets move to Aset Lainnya', () => {
  assert.deepEqual(tujuanSah(tetap, 'RUSAK_BERAT'), ['ASET_LAINNYA'])
  assert.deepEqual(tujuanSah(tetap, 'HILANG'), ['ASET_LAINNYA'])
  assert.deepEqual(tujuanSah(tetap, 'PERUBAHAN_FUNGSI'), ['KODE_LAIN', 'ASET_LAINNYA'])
  assert.deepEqual(tujuanSah({ kib: 'G', status: 'AKTIF' }, 'RUSAK_BERAT'), [])
})

test('only a lost asset that was found can return from Aset Lainnya', () => {
  const lain = { ...tetap, posReklasifikasi: 'ASET_LAINNYA' }
  assert.deepEqual(tujuanSah({ ...lain, hilang: { golongan: '1' } }, 'HILANG'), ['KEMBALI'])
  assert.deepEqual(tujuanSah(lain, 'HILANG'), [])
  assert.deepEqual(tujuanSah(lain, 'KESALAHAN_KODE'), [])
})

test('disposed assets cannot be reclassified', () => {
  assert.deepEqual(tujuanSah({ kib: 'B', status: 'DIHAPUSKAN' }, 'KESALAHAN_KODE'), [])
})

test('target code decides the KIB', () => {
  assert.equal(kibDariKode('1.3.4.01'), 'D')
  assert.equal(kibDariKode('1.5.3'), 'G')
  assert.equal(kibDariKode('1.5.4.01'), undefined)
})

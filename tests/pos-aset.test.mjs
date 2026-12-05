import test from 'node:test'
import assert from 'node:assert/strict'
import { posAset } from '../src/lib/reklasifikasi.ts'

test('filter position separates reclassified assets from their KIB', () => {
  assert.equal(posAset({ kib: 'D' }), 'D')
  assert.equal(posAset({ kib: 'D', posReklasifikasi: 'ASET_LAINNYA' }), 'LAIN')
  assert.equal(posAset({ kib: 'D', posReklasifikasi: 'BERSEJARAH' }), 'SEJARAH')
})

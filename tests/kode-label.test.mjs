import test from 'node:test'
import assert from 'node:assert/strict'
import { susunKodeLabel } from '../src/lib/kode-label.ts'

test('kode label: golongan, waktu pencatatan, nomor urut, tanpa pemisah', () => {
  assert.equal(susunKodeLabel('B', new Date(2026, 11, 15, 9, 5, 7), 123), 'B261215090507000123')
})

test('kode label berbeda untuk nomor urut berbeda pada detik yang sama', () => {
  const waktu = new Date(2027, 0, 1)
  assert.notEqual(susunKodeLabel('A', waktu, 1), susunKodeLabel('A', waktu, 2))
})

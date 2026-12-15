import test from 'node:test'
import assert from 'node:assert/strict'
import { alasanTolakMutasi, aksiMutasi } from '../src/lib/mutasi.ts'
import { kunciPosisi, umurSetelahPindahKode } from '../src/lib/reklasifikasi.ts'

const mutasi = (status, riwayat = []) => ({
  status,
  riwayat,
  asalSkpdNama: 'Dinas A',
  tujuan: { skpdNama: 'Dinas B' },
})
const orang = (role, skpdNama, id = role) => ({ id, role, skpdNama })

test('removed, lost and lent assets cannot be transferred', () => {
  assert.equal(alasanTolakMutasi({ status: 'AKTIF' }, 'ANTAR_SKPD'), null)
  assert.match(alasanTolakMutasi({ status: 'DIHAPUSKAN' }, 'INTERNAL'), /dihapus/)
  assert.match(alasanTolakMutasi({ status: 'AKTIF', hilang: { golongan: 'x' } }, 'INTERNAL'), /hilang/)
  assert.match(alasanTolakMutasi({ status: 'DISEWA' }, 'ANTAR_SKPD'), /dimanfaatkan/)
  assert.equal(alasanTolakMutasi({ status: 'DISEWA' }, 'INTERNAL'), null)
})

test('the receiving SKPD head accepts, after the asset administrator verifies', () => {
  assert.deepEqual(aksiMutasi(orang('ADMIN_BMD'), mutasi('DIAJUKAN')), ['VERIFIKASI', 'TOLAK'])
  assert.deepEqual(aksiMutasi(orang('KEPALA_SKPD', 'Dinas B'), mutasi('DIVERIFIKASI')), ['SETUJUI', 'TOLAK'])
  assert.deepEqual(aksiMutasi(orang('KEPALA_SKPD', 'Dinas A'), mutasi('DIVERIFIKASI')), [])
  assert.deepEqual(aksiMutasi(orang('SUPER_ADMIN', undefined, 's'), mutasi('DIVERIFIKASI', [{ userId: 's' }])), [])
  assert.deepEqual(aksiMutasi(orang('SUPER_ADMIN'), mutasi('SELESAI')), [])
})

test('moving to another code takes that code useful life', () => {
  const gedung = { umurEkonomis: 22, masaManfaatPemeliharaan: 2 }
  assert.equal(umurSetelahPindahKode(gedung, 'A', 30), 0)
  assert.equal(umurSetelahPindahKode(gedung, 'B', 5), 7)
  assert.equal(umurSetelahPindahKode(gedung, 'C', null), 22)
  assert.equal(umurSetelahPindahKode({ umurEkonomis: 0 }, 'C', null), null)
})

test('depreciation alone does not invalidate a pending reclassification', () => {
  const posisi = { kib: 'B', kodeBarang: '1', pos: 'KIB B', nilaiPerolehan: 10, akumulasiPenyusutan: 1, nilaiBuku: 9 }
  assert.equal(kunciPosisi(posisi), kunciPosisi({ ...posisi, akumulasiPenyusutan: 2, nilaiBuku: 8 }))
  assert.notEqual(kunciPosisi(posisi), kunciPosisi({ ...posisi, nilaiPerolehan: 11 }))
})

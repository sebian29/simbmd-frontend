import test from 'node:test'
import assert from 'node:assert/strict'
import { galatRkbmd, halanganPemeliharaan, kebutuhanRiil, rincianRkbmd } from '../src/lib/rkbmd.ts'

const dasar = { skpdNama: 'Dinas A', jumlah: 1, asetId: 'a1' }

test('utilization plans need purpose, form and period, never a cost', () => {
  const u = { ...dasar, jenis: 'PEMANFAATAN' }
  assert.deepEqual(Object.keys(galatRkbmd(u)).sort(), ['bentuk', 'jangka', 'peruntukan'])
  const lengkap = { ...u, bentuk: 'Sewa', jangkaWaktu: '3 tahun', peruntukan: 'Kantin' }
  assert.deepEqual(galatRkbmd(lengkap), {})
  assert.ok(!rincianRkbmd(lengkap).some(([label]) => /biaya/i.test(label)))
})

test('procurement is blocked when existing items already meet the standard need', () => {
  const u = { skpdNama: 'Dinas A', jumlah: 4, jenis: 'PENGADAAN', program: 'x', kodeBarang: '1.3.2', kebutuhanMaksimum: 5, jumlahOptimalisasi: 5 }
  assert.ok(galatRkbmd(u).optimalisasi)
  assert.deepEqual(galatRkbmd({ ...u, jumlahOptimalisasi: 2 }), {})
  assert.equal(kebutuhanRiil(10, 5, 2), 3)
  assert.equal(kebutuhanRiil(2, 9, 2), 2)
})

test('heavily damaged and utilised items cannot be proposed for maintenance', () => {
  assert.match(halanganPemeliharaan({ kondisi: 'RUSAK_BERAT', status: 'AKTIF' }), /rusak berat/)
  assert.match(halanganPemeliharaan({ kondisi: 'BAIK', status: 'DISEWA' }), /pemanfaatan/)
  assert.equal(halanganPemeliharaan({ kondisi: 'RUSAK_RINGAN', status: 'AKTIF' }), null)
})

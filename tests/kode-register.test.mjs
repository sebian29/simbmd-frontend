import test from 'node:test'
import assert from 'node:assert/strict'
import { kodeBarangLengkap, kodeLokasi, registerRingkas, susunRegister, uraiRegister } from '../src/lib/kode-register.ts'
import { kodeInduk, levelDariKode, rapikanKodeUnit } from '../src/lib/organisasi.ts'
import { berpagu, pilihanSumberDana } from '../src/lib/sumber-dana.ts'

const lokasi = kodeLokasi({ tingkat: 'KABUPATEN', kodeProvinsi: '35', kodeKabKota: '14', kodePengguna: '010101', kodeKuasa: '103' })

test('kode lokasi 24 digit dalam 7 level sesuai Lampiran Permendagri 108/2016', () => {
  assert.equal(lokasi, '12.01.35.14.010101.00103.00000')
  assert.equal(lokasi.replace(/\./g, '').length, 24)
  assert.equal(
    kodeLokasi({ tingkat: 'PROVINSI', kodeProvinsi: '81', kodeKabKota: '09', komptabilitas: 'EKSTRAKOMPTABEL', kodePengguna: '010201' }),
    '11.02.81.00.010201.00000.00000',
  )
})

test('kode register memuat lokasi, barang 7 level, tahun, dan nomor urut 6 digit', () => {
  assert.equal(kodeBarangLengkap('1.3.2.04'), '1.3.2.04.00.00.000')
  const kode = susunRegister(lokasi, kodeBarangLengkap('1.3.2.02.01.01.3'), 2026, 2)
  assert.equal(kode, '12.01.35.14.010101.00103.00000/1.3.2.02.01.01.003/2026/000002')
  assert.deepEqual(uraiRegister(kode), { lokasi, barang: '1.3.2.02.01.01.003', tahun: 2026, urut: 2 })
  assert.equal(registerRingkas(kode), '1.3.2.02.01.01.003/2026/000002')
  assert.equal(uraiRegister('REG/2026/0001'), null)
  assert.equal(registerRingkas('REG/2026/0001'), 'REG/2026/0001')
})

test('kode unit organisasi berjenjang, dengan atau tanpa titik', () => {
  assert.equal(rapikanKodeUnit(' 010201 '), '01.02.01')
  assert.equal(rapikanKodeUnit('01.02.01.00001'), '01.02.01.00001')
  assert.equal(rapikanKodeUnit('0102010000100002'), '01.02.01.00001.00002')
  assert.equal(rapikanKodeUnit('1.01'), '')
  assert.equal(rapikanKodeUnit('01020'), '')
  assert.equal(levelDariKode('01.02'), 'BIDANG')
  assert.equal(levelDariKode('01.02.01.00001'), 'KUASA')
  assert.equal(kodeInduk('01.02.01'), '01.02')
  assert.equal(kodeInduk('01'), null)
  // Titik pada kode SKPD dibuang saat menjadi kode lokasi.
  assert.equal(kodeLokasi({ tingkat: 'KABUPATEN', kodeProvinsi: '35', kodeKabKota: '14', kodePengguna: '01.02.01' }).split('.')[4], '010201')
})

test('pilihan sumber dana mengikuti cara perolehan dan hanya anggaran yang berpagu', () => {
  const daftar = [{ nama: 'APBD', jenis: 'APBD' }, { nama: 'APBD', jenis: 'APBD' }, { nama: 'Hibah Pusat', jenis: 'HIBAH' }]
  assert.deepEqual(pilihanSumberDana(daftar, 'APBD'), ['APBD'])
  assert.equal(berpagu('APBD'), true)
  assert.equal(berpagu('HIBAH'), false)
})

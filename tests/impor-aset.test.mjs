import test from 'node:test'
import assert from 'node:assert/strict'
import { angkaNominal, barisKeAset, kunciAset, siapkanRujukan, tanggalBaris } from '../src/lib/impor-aset.ts'

const rujukan = (lebih = {}) =>
  siapkanRujukan({
    skpd: [{ id: 's1', kode: '01.01.01', singkatan: 'DISDIK', nama: 'Dinas Pendidikan' }],
    lokasi: [{ id: 'l1', nama: 'Gedung A', skpdNama: 'Dinas Pendidikan', alamat: 'Jalan A' }],
    kodefikasi: [
      { id: 'k1', kode: '1.3.2.01', nama: 'Meja', aktif: true },
      { id: 'k2', kode: '1.3.1.01', nama: 'Tanah', aktif: true },
      { id: 'k3', kode: '1.1.1', nama: 'Kas', aktif: true },
    ],
    hariIni: '2026-12-15',
    ...lebih,
  })

const baris = { nama: 'Meja Kerja', kode: '1.3.2.01', skpd: 'disdik', lokasi: 'gedung a', tanggal_perolehan: '05/01/2026', nilai_perolehan: '1.500.000,50' }

test('nominal dan tanggal menerima bentuk yang lazim', () => {
  assert.equal(angkaNominal('1.500.000,50'), 1500000.5)
  assert.equal(angkaNominal('Rp 1.500.000'), 1500000)
  assert.equal(angkaNominal('1500000.5'), 1500000.5)
  assert.ok(Number.isNaN(angkaNominal('seribu')))
  assert.equal(tanggalBaris('5/1/2026'), '2026-01-05')
  assert.equal(tanggalBaris('46027'), '2026-01-05')
  assert.equal(tanggalBaris('2026-02-30'), '')
})

test('baris sah menjadi isian aset', () => {
  const { aset, galat } = barisKeAset(baris, rujukan())
  assert.equal(galat, undefined)
  assert.equal(aset.kib, 'B')
  assert.equal(aset.skpdId, 's1')
  assert.equal(aset.komponenNilai.hargaBeli, 1500000.5)
  assert.equal(aset.kondisi, 'BAIK')
  assert.equal(barisKeAset({ ...baris, kode: '1.3.1.01' }, rujukan()).aset.umurBawaan, 0)
})

test('baris bermasalah diberi alasan', () => {
  const tolak = (lebih, r = rujukan()) => barisKeAset({ ...baris, ...lebih }, r).galat
  assert.match(tolak({ nama: '' }), /nama wajib/)
  assert.match(tolak({ kode: '9.9' }), /tidak ada di master/)
  assert.match(tolak({ kode: '1.1.1' }), /bukan kode aset/)
  assert.match(tolak({ lokasi: 'Gudang' }), /tidak terdaftar/)
  assert.match(tolak({ tanggal_perolehan: '2027-01-01' }), /melewati hari ini/)
  assert.match(tolak({ nilai_perolehan: '0' }), /lebih dari nol/)
  assert.match(tolak({}, rujukan({ skpdWajib: 'Dinas Kesehatan' })), /hanya dapat mencatat/)
})

test('kunci duplikat mengabaikan huruf besar, spasi ganda, dan jam perolehan', () => {
  const a = { nama: 'Meja Kerja', golongan: '1.3.2.01', skpdId: 's1', lokasiId: 'l1', tanggalPerolehan: '2026-01-05', nilaiPerolehan: 1500000.5 }
  assert.equal(kunciAset(a), kunciAset({ ...a, nama: 'meja  kerja ', tanggalPerolehan: '2026-01-05T05:00:00.000Z', nomorDokumen: '' }))
  assert.notEqual(kunciAset(a), kunciAset({ ...a, ruangan: 'Ruang 2' }))
  assert.notEqual(kunciAset(a), kunciAset({ ...a, nilaiPerolehan: 1500000 }))
})

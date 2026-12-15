import test from 'node:test'
import assert from 'node:assert/strict'
import {
  asetUntukOpname, butirOpname, cakupanBentrok, belumDiperiksa, bolehKelolaOpname,
  persenOpname, ringkasOpname, selisihButir, statusRuangan, susunKir, terikatSkpd,
} from '../src/lib/opname.ts'

const sekarang = new Date('2026-12-12T00:00:00Z')
const aset = (id, o = {}) => ({
  id, kodeRegister: `R-${id}`, nama: `Barang ${id}`, skpdId: 's1', skpdNama: 'Dinas A', lokasiId: 'l1',
  lokasiNama: 'Gedung 1', ruangan: 'Ruang 101', kondisi: 'BAIK', status: 'AKTIF', nilaiBuku: 100, ...o,
})

test('KIR dikelompokkan per SKPD, lokasi, dan ruangan serta melewati aset yang dihapuskan', () => {
  const kir = susunKir([
    aset('1'), aset('2'), aset('3', { ruangan: 'Ruang 102' }), aset('4', { status: 'DIHAPUSKAN' }), aset('5', { ruangan: undefined }),
  ], sekarang)
  assert.equal(kir.length, 3)
  const r101 = kir.find((k) => k.ruangan === 'Ruang 101')
  assert.equal(r101.jumlahItem, 2)
  assert.equal(r101.nilai, 200)
  assert.ok(kir.some((k) => k.ruangan === 'Tanpa ruangan'))
})

test('status KIR: belum lengkap, lengkap, dan selisih', () => {
  const baru = '2026-10-01T00:00:00Z'
  const lama = '2025-01-01T00:00:00Z'
  assert.equal(statusRuangan([{}, {}], sekarang), 'BELUM_LENGKAP')
  assert.equal(statusRuangan([{ opnameTerakhir: baru }, { opnameTerakhir: lama }], sekarang), 'BELUM_LENGKAP')
  assert.equal(statusRuangan([{ opnameTerakhir: baru }, { opnameTerakhir: baru }], sekarang), 'LENGKAP')
  assert.equal(statusRuangan([{ opnameTerakhir: baru }, { opnameTidakDitemukan: true }], sekarang), 'SELISIH')
})

test('terakhirOpname KIR memakai tanggal terbaru dari barang di ruangan itu', () => {
  const [kir] = susunKir([aset('1', { opnameTerakhir: '2026-03-01T00:00:00Z' }), aset('2', { opnameTerakhir: '2026-09-01T00:00:00Z' })], sekarang)
  assert.equal(kir.terakhirOpname, '2026-09-01T00:00:00Z')
})

test('cakupan opname: seluruh SKPD atau satu ruangan', () => {
  const daftar = [aset('1'), aset('2', { ruangan: 'Ruang 102' }), aset('3', { skpdId: 's2' }), aset('4', { status: 'DIMUSNAHKAN' })]
  assert.equal(asetUntukOpname(daftar, 's1').length, 2)
  assert.equal(asetUntukOpname(daftar, 's1', 'Ruang 102').length, 1)
})

test('selisih hanya dihitung dari barang yang sudah diperiksa', () => {
  const b = butirOpname(aset('1'))
  assert.deepEqual(selisihButir(b), { hilang: false, kondisiBeda: false, ruanganBeda: false })
  assert.equal(selisihButir({ ...b, hasil: 'TIDAK_DITEMUKAN' }).hilang, true)
  const ditemukan = { ...b, hasil: 'DITEMUKAN', kondisiFisik: 'RUSAK_RINGAN', ruanganFisik: 'Ruang 202' }
  assert.deepEqual(selisihButir(ditemukan), { hilang: false, kondisiBeda: true, ruanganBeda: true })
  assert.deepEqual(selisihButir({ ...ditemukan, kondisiFisik: 'BAIK', ruanganFisik: 'Ruang 101' }), { hilang: false, kondisiBeda: false, ruanganBeda: false })
})

test('ringkasan opname menghitung progres, selisih nilai, dan temuan', () => {
  const [a, b, c, d] = ['1', '2', '3', '4'].map((id) => butirOpname(aset(id, { nilaiBuku: 100 })))
  const r = ringkasOpname([
    { ...a, hasil: 'DITEMUKAN', kondisiFisik: 'BAIK' },
    { ...b, hasil: 'DITEMUKAN', kondisiFisik: 'RUSAK_BERAT' },
    { ...c, hasil: 'TIDAK_DITEMUKAN' },
    d,
  ], 2)
  assert.deepEqual(r, {
    totalAset: 4, sudahDicek: 3, ditemukan: 2, tidakDitemukan: 1, kondisiBerbeda: 1,
    ruanganBerbeda: 0, jumlahTemuan: 2, selisihNilai: -100,
  })
  assert.equal(persenOpname(r), 75)
  assert.equal(persenOpname({ sudahDicek: 0, totalAset: 0 }), 0)
})

test('sesi baru tidak bisa diselesaikan selama masih ada barang belum diperiksa', () => {
  const butir = [butirOpname(aset('1')), { ...butirOpname(aset('2')), hasil: 'DITEMUKAN' }]
  assert.equal(belumDiperiksa(butir), 1)
})

test('sesi bentrok bila cakupan tumpang tindih', () => {
  assert.equal(cakupanBentrok({ skpdId: 's1' }, { skpdId: 's1', ruangan: 'R1' }), true)
  assert.equal(cakupanBentrok({ skpdId: 's1', ruangan: 'R1' }, { skpdId: 's1', ruangan: 'R2' }), false)
  assert.equal(cakupanBentrok({ skpdId: 's1', ruangan: 'R1' }, { skpdId: 's1', ruangan: 'R1' }), true)
  assert.equal(cakupanBentrok({ skpdId: 's1' }, { skpdId: 's2' }), false)
})

test('hak akses opname per peran', () => {
  assert.equal(bolehKelolaOpname('PENGURUS_BARANG'), true)
  assert.equal(bolehKelolaOpname('AUDITOR'), false)
  assert.equal(terikatSkpd('PENGURUS_BARANG'), true)
  assert.equal(terikatSkpd('ADMIN_BMD'), false)
})

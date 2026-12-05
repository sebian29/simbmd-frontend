import test from 'node:test'
import assert from 'node:assert/strict'
import { aksiTutupBuku, periodeTerkunci, ringkasanTutupBuku } from '../src/lib/tutup-buku.ts'

const skpd = 'Dinas Pendidikan'
const pengurus = { id: 'u1', role: 'PENGURUS_BARANG', skpdNama: skpd }
const admin = { id: 'u2', role: 'ADMIN_BMD' }
const kepala = { id: 'u3', role: 'KEPALA_SKPD', skpdNama: skpd }
const pengajuan = (status, ...userIds) => ({ status, riwayat: userIds.map((userId) => ({ userId })) })

test('each level only gets its own step', () => {
  assert.deepEqual(aksiTutupBuku(pengurus, skpd), ['AJUKAN'])
  assert.deepEqual(aksiTutupBuku(kepala, skpd, pengajuan('DIAJUKAN', 'u1')), [])
  assert.deepEqual(aksiTutupBuku(admin, skpd, pengajuan('DIAJUKAN', 'u1')), ['VERIFIKASI', 'TOLAK'])
  assert.deepEqual(aksiTutupBuku(kepala, skpd, pengajuan('DIVERIFIKASI', 'u1', 'u2')), ['SETUJUI', 'TOLAK'])
  assert.deepEqual(aksiTutupBuku(kepala, 'Dinas Sosial'), [])
})

test('one person cannot act on two levels, even Super Admin', () => {
  const root = { id: 'u9', role: 'SUPER_ADMIN' }
  assert.deepEqual(aksiTutupBuku(root, skpd, pengajuan('DIAJUKAN', 'u9')), [])
})

test('saldo counts assets up to the closed year, without disposed ones', () => {
  const aset = (tahun, nilai, status = 'AKTIF') => ({
    skpdId: 's1', kib: 'B', status, tanggalPerolehan: `${tahun}-06-01T00:00:00Z`,
    nilaiPerolehan: nilai, akumulasiPenyusutan: 0, nilaiBuku: nilai,
  })
  const hasil = ringkasanTutupBuku(
    [aset(2024, 10), aset(2026, 20), aset(2027, 40), aset(2025, 80, 'DIHAPUSKAN')],
    's1',
    2026,
  )
  assert.equal(hasil.jumlahAset, 2)
  assert.equal(hasil.totalNilaiPerolehan, 30)
})

test('periods up to the closed year are locked only after final approval', () => {
  const daftar = [{ skpdId: 's1', tahun: 2026, status: 'DIVERIFIKASI' }]
  assert.equal(periodeTerkunci(daftar, 's1', 2026), false)
  daftar[0].status = 'SELESAI'
  assert.equal(periodeTerkunci(daftar, 's1', 2025), true)
  assert.equal(periodeTerkunci(daftar, 's1', 2027), false)
  assert.equal(periodeTerkunci(daftar, 's2', 2026), false)
})

test('assets moved to Aset Lainnya get their own line without changing the total', () => {
  const aset = (posReklasifikasi) => ({
    skpdId: 's1', kib: 'B', status: 'AKTIF', tanggalPerolehan: '2025-01-01T00:00:00Z', posReklasifikasi,
    nilaiPerolehan: 10, akumulasiPenyusutan: 0, nilaiBuku: 10,
  })
  const hasil = ringkasanTutupBuku([aset(), aset('ASET_LAINNYA')], 's1', 2026)
  assert.deepEqual(hasil.perKib.map((b) => [b.kib, b.jumlah]), [['B', 1], ['LAIN', 1]])
  assert.equal(hasil.totalNilaiPerolehan, 20)
})

test('historical assets leave their KIB line but still count as units', () => {
  const aset = (posReklasifikasi, nilai) => ({
    skpdId: 's1', kib: 'C', status: 'AKTIF', tanggalPerolehan: '2025-01-01T00:00:00Z', posReklasifikasi,
    nilaiPerolehan: nilai, akumulasiPenyusutan: 0, nilaiBuku: nilai,
  })
  const hasil = ringkasanTutupBuku([aset(undefined, 10), aset('BERSEJARAH', 0)], 's1', 2026)
  assert.deepEqual(hasil.perKib.map((b) => [b.kib, b.jumlah, b.nilai]), [['C', 1, 10], ['SEJARAH', 1, 0]])
  assert.equal(hasil.jumlahAset, 2)
})

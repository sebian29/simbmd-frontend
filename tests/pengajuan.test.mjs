import test from 'node:test'
import assert from 'node:assert/strict'
import { galatPemanfaatan, galatPengadaan, halanganPemanfaatan, rkbmdTersedia } from '../src/lib/pengajuan.ts'

const rkbmd = [
  { id: 'r1', jenis: 'PENGADAAN', status: 'DISETUJUI', jumlah: 10 },
  { id: 'r2', jenis: 'PENGADAAN', status: 'DIAJUKAN', jumlah: 5 },
  { id: 'r3', jenis: 'PEMELIHARAAN', status: 'DISETUJUI', jumlah: 1 },
]

test('hanya RKBMD pengadaan yang disetujui; paket ditolak tidak mengurangi sisa', () => {
  const paket = [
    { rkbmdId: 'r1', jumlah: 4, workflowStatus: 'DRAFT' },
    { rkbmdId: 'r1', jumlah: 3, workflowStatus: 'DITOLAK' },
  ]
  assert.deepEqual(rkbmdTersedia(rkbmd, paket).map((r) => [r.id, r.sisa]), [['r1', 6]])
  assert.deepEqual(rkbmdTersedia(rkbmd, [{ rkbmdId: 'r1', jumlah: 10, workflowStatus: 'SELESAI' }]), [])
})

test('jumlah pengadaan tidak boleh melebihi sisa; swakelola tanpa penyedia', () => {
  const isi = { rkbmdId: 'r1', paket: 'P', metode: 'SWAKELOLA', penyedia: '', jumlah: 7, nilaiKontrak: 1, mulai: '2027-01-02', selesai: '2027-01-01' }
  assert.deepEqual(Object.keys(galatPengadaan(isi, 6)).sort(), ['jumlah', 'selesai'])
})

test('barang yang sedang diperjanjikan tidak bisa dimanfaatkan lagi', () => {
  const lama = [{ asetId: 'a', nomor: 'PMP/1', workflowStatus: 'DRAFT', periodeSelesai: '2028-01-01' }]
  assert.match(halanganPemanfaatan({ id: 'a', status: 'AKTIF' }, lama, '2027-01-01'), /PMP\/1/)
  assert.equal(halanganPemanfaatan({ id: 'a', status: 'AKTIF' }, lama, '2029-01-01'), null)
})

test('pinjam pakai boleh bernilai nol, sewa tidak', () => {
  const isi = { asetId: 'a', mitra: 'M', nilai: 0, periodeMulai: '2027-01-01', periodeSelesai: '2028-01-01' }
  assert.deepEqual(galatPemanfaatan({ ...isi, bentuk: 'PINJAM_PAKAI' }), {})
  assert.ok(galatPemanfaatan({ ...isi, bentuk: 'SEWA' }).nilai)
})

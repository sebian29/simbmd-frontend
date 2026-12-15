import test from 'node:test'
import assert from 'node:assert/strict'
import { aksiPersetujuan } from '../src/lib/persetujuan.ts'

const skpd = 'Dinas Pendidikan'
const pengurus = { id: 'u1', role: 'PENGURUS_BARANG', skpdNama: skpd }
const admin = { id: 'u2', role: 'ADMIN_BMD' }
const kepala = { id: 'u3', role: 'KEPALA_SKPD', skpdNama: skpd }
const pengajuan = (status, ...userIds) => ({ status, riwayat: userIds.map((userId) => ({ userId })) })

test('each level only gets its own step', () => {
  assert.deepEqual(aksiPersetujuan(pengurus, skpd), ['AJUKAN'])
  assert.deepEqual(aksiPersetujuan(kepala, skpd, pengajuan('DIAJUKAN', 'u1')), [])
  assert.deepEqual(aksiPersetujuan(admin, skpd, pengajuan('DIAJUKAN', 'u1')), ['VERIFIKASI', 'TOLAK'])
  assert.deepEqual(aksiPersetujuan(kepala, skpd, pengajuan('DIVERIFIKASI', 'u1', 'u2')), ['SETUJUI', 'TOLAK'])
  assert.deepEqual(aksiPersetujuan(kepala, 'Dinas Sosial'), [])
})

test('one person cannot act on two levels, even Super Admin', () => {
  const root = { id: 'u9', role: 'SUPER_ADMIN' }
  assert.deepEqual(aksiPersetujuan(root, skpd, pengajuan('DIAJUKAN', 'u9')), [])
})
